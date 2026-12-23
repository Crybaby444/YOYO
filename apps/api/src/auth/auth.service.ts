import { randomBytes } from 'node:crypto';
import { ActivityService } from '../activity/activity.service';
import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_LOCALE, isLocale, type Locale, type LoginRequest, type RegisterRequest } from '@yoyo/shared';
import { CLOCK, type Clock } from '../clock/clock';
import { AppError, mailUnavailable } from '../common/app-error';
import { RateLimiter } from '../common/rate-limiter';
import { RATE_LIMITS } from '../common/rate-limits';
import { ENV, type Env } from '../config/env';
import type { EmailToken, EmailTokenType, Prisma, User } from '../generated/prisma/client';
import { isUniqueViolation } from '../prisma/unique-violation';
import { MailService } from '../mail/mail.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenService } from './access-token.service';
import { claimUnconfirmed, lockUser } from './account-claim';
import { AccountMailLimit } from './account-mail-limit';
import type { SessionTokens } from './cookies';
import { confirmation, type Device } from './device-cookie.service';
import type { GoogleIdentity } from './google-oauth.service';
import { PasswordService } from './password.service';
import { TwoFactorService } from './two-factor.service';
import { assertUsernameFree, generateUsername } from './identity';
import { hashToken, RefreshTokenService, type SessionMeta } from './refresh-token.service';

const HOUR = 3_600_000;
/** The email confirmation link works for 24 hours. */
const EMAIL_VERIFICATION_TTL_MS = 24 * HOUR;
/** The password reset link works for 1 hour. */
const PASSWORD_RESET_TTL_MS = HOUR;

const emailTaken = () => new AppError('AUTH_EMAIL_TAKEN', 409);
const invalidCredentials = () => new AppError('AUTH_INVALID_CREDENTIALS', 401);
const unauthenticated = () => new AppError('AUTH_UNAUTHENTICATED', 401);
const invalidLink = () =>
  new AppError('VALIDATION_FAILED', 400, 'This link is not valid', { token: 'This link is not valid' });

const GOOGLE = 'google' as const;

/** The site language of a path: `/lv/…` → lv, `/ru` → ru, anything else → en. */
export function localeFromPath(path: string): Locale {
  const first = path.split(/[/?#]/)[1] ?? '';
  return isLocale(first) ? first : DEFAULT_LOCALE;
}

/** `https://site` + `/lv` (no prefix for English) + path + `?token=…`, matching the site's URL scheme. */
function webLink(origin: string, locale: string, path: string, token: string): string {
  const prefix = isLocale(locale) && locale !== DEFAULT_LOCALE ? `/${locale}` : '';
  return `${origin}${prefix}${path}?token=${encodeURIComponent(token)}`;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly activity: ActivityService,
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly mail: MailService,
    private readonly mailLimit: AccountMailLimit,
    private readonly limiter: RateLimiter,
    private readonly analytics: AnalyticsService,
    private readonly twoFactor: TwoFactorService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Pick<Env, 'WEB_ORIGIN'>,
  ) {}

  /** Creates the account, signs it in and emails the confirmation link (in the background). */
  async register(input: RegisterRequest, meta: SessionMeta): Promise<{ user: User; session: SessionTokens }> {
    if (await this.prisma.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
      throw emailTaken();
    }
    await assertUsernameFree(this.prisma, input.username);
    const passwordHash = await this.passwords.hash(input.password);
    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          email: input.email,
          passwordHash,
          name: input.name,
          username: input.username,
          adultConfirmedAt: this.clock.now(),
          dataConsentAt: this.clock.now(),
          locale: input.locale ?? DEFAULT_LOCALE,
          createdAt: this.clock.now(),
        },
      });
    } catch (error) {
      // Two registrations raced past the checks above: the unique index decides which.
      if (isUniqueViolation(error)) {
        if (
          (await this.prisma.user.findUnique({
            where: { username: input.username },
            select: { id: true },
          })) !== null
        )
          await assertUsernameFree(this.prisma, input.username);
        throw emailTaken();
      }
      throw error;
    }
    // Taken back by the owner of the mailbox before this first session: the address is theirs.
    const session = await this.startSession(user, meta, emailTaken);
    this.activity.record(
      'USER_REGISTERED',
      user.id,
      { type: 'USER', id: user.id },
      user.username ? `@${user.username}` : user.name,
    );
    await this.sendVerification(user);
    await this.analytics.count('FUNNEL', 'SIGNUP');
    return { user, session };
  }

  /** Marks the email confirmed. The link works once: every confirmation link of the user is used up. */
  async verifyEmail(token: string): Promise<User> {
    const row = await this.openEmailToken(token, 'VERIFY_EMAIL');
    const now = this.clock.now();
    await this.useEmailToken(row, now);
    await this.prisma.user.updateMany({
      where: { id: row.userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    await this.prisma.emailToken.updateMany({
      where: { userId: row.userId, type: 'VERIFY_EMAIL', usedAt: null },
      data: { usedAt: now },
    });
    return this.prisma.user.findUniqueOrThrow({ where: { id: row.userId } });
  }

  /**
   * Wrong password, unknown email and password-less accounts all get the same 401, after the same
   * argon2 work. Blocked accounts hear 403 only once the password was right.
   */
  async login(input: LoginRequest, meta: SessionMeta): Promise<{ user: User; session: SessionTokens }> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const passwordOk = await this.passwords.verify(user?.passwordHash ?? null, input.password);
    if (!user || !passwordOk || user.deletedAt !== null) throw invalidCredentials();
    if (user.blockedAt !== null) throw new AppError('AUTH_BLOCKED', 403);
    await this.twoFactor.checkSignIn(user, input.code);
    const session = await this.startSession(user, meta, invalidCredentials);
    this.activity.record('USER_SIGNED_IN', user.id, null, 'password');
    return { user, session };
  }

  /**
   * Whether this browser signed in to the live account with this email since the email was last confirmed:
   * before that it may have been a stranger's, who registered the address first. With `confirmed`, the
   * browser of an account that never confirmed its email is not known either: anybody can make such accounts,
   * and for codes each would bring some of its own.
   */
  async knows(
    device: Device,
    email: string,
    { confirmed = false }: { confirmed?: boolean } = {},
  ): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, deletedAt: true, emailVerifiedAt: true },
    });
    if (!user || user.deletedAt !== null || user.id !== device.userId) return false;
    if (confirmed && user.emailVerifiedAt === null) return false;
    return device.confirmation === confirmation(user);
  }

  /** Rotates the refresh token; blocked or deleted accounts lose the session instead. */
  async refresh(refreshToken: string, meta: SessionMeta): Promise<{ user: User; session: SessionTokens }> {
    const { user, ...rotated } = await this.refreshTokens.rotate(refreshToken, meta);
    if (user.deletedAt !== null || user.blockedAt !== null) {
      await this.refreshTokens.revokeFamily(rotated.token);
      if (user.blockedAt) throw new AppError('AUTH_BLOCKED', 403);
      throw unauthenticated();
    }
    const accessToken = await this.accessTokens.issue(user, rotated.familyId);
    return { user, session: { accessToken, refreshToken: rotated.token } };
  }

  logout(refreshToken: string): Promise<void> {
    return this.refreshTokens.revokeFamily(refreshToken);
  }

  logoutEverywhere(userId: string): Promise<void> {
    return this.refreshTokens.revokeAll(userId);
  }

  /**
   * The Yoyo user behind a Google identity: the linked one; else the account with that email, now
   * linked; else a new confirmed account without a password. Blocked accounts get 403.
   */
  async signInWithGoogle(
    identity: GoogleIdentity,
    locale: Locale,
    provider: 'google' | 'apple' = GOOGLE,
  ): Promise<User> {
    let user: User;
    try {
      user = await this.resolveGoogleUser(identity, locale, provider);
    } catch (error) {
      // A parallel callback for the same person created the link or the account first: use theirs.
      if (!isUniqueViolation(error)) throw error;
      user = await this.resolveGoogleUser(identity, locale, provider);
    }
    if (user.deletedAt !== null) throw unauthenticated();
    if (user.blockedAt !== null) throw new AppError('AUTH_BLOCKED', 403);
    // Google can't ask for the app's code: an account with two-step sign-in uses email, password and code.
    if (this.twoFactor.enabled(user)) throw new AppError('AUTH_CODE_REQUIRED', 401);
    this.activity.record('USER_SIGNED_IN', user.id, null, provider);
    return user;
  }

  /** A Google or Apple identity → its user: the linked one, the one with that confirmed email, or a new one. */
  private async resolveGoogleUser(identity: GoogleIdentity, locale: Locale, provider: string): Promise<User> {
    const now = this.clock.now();
    const link = await this.prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider, providerAccountId: identity.sub } },
      include: { user: true },
    });
    if (link) return link.user;

    const existing = await this.prisma.user.findUnique({ where: { email: identity.email } });
    if (existing) {
      const unconfirmed = existing.emailVerifiedAt === null;
      const user = await this.prisma.$transaction(async (tx) => {
        if (unconfirmed) await lockUser(tx, existing.id);
        await tx.oAuthAccount.create({
          data: { userId: existing.id, provider, providerAccountId: identity.sub, createdAt: now },
        });
        if (!unconfirmed) return existing;
        // Whoever registered this email never proved the mailbox; Google just did.
        return claimUnconfirmed(tx, existing.id, identity.email, now);
      });
      return user;
    }

    const name = identity.name?.trim().slice(0, 60) || identity.email.split('@')[0]!.slice(0, 60);
    return this.prisma.user.create({
      data: {
        email: identity.email,
        name,
        // A username from the email; the birth date is asked before renting or lending.
        username: await generateUsername(this.prisma, identity.email.split('@')[0] ?? name),
        locale,
        emailVerifiedAt: now,
        createdAt: now,
        oauthAccounts: { create: { provider, providerAccountId: identity.sub, createdAt: now } },
      },
    });
  }

  /** For an account an administrator made without a password: the link to choose one (the reset link). */
  async sendSetPasswordLink(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const token = await this.issueEmailToken(user.id, 'RESET_PASSWORD', PASSWORD_RESET_TTL_MS);
    void this.mail.sendPasswordReset(
      user,
      webLink(this.env.WEB_ORIGIN, user.locale, '/reset-password', token),
    );
  }

  /**
   * Emails a reset link if the account exists. Callers answer 202 either way (no account enumeration). The day's
   * limits (429) and mail (503) are asked before looking for the account, so they say nothing about it either.
   */
  async forgotPassword(email: string, ip: string): Promise<void> {
    if (!this.mailLimit.take(ip, 'reset-password', { also: RATE_LIMITS.forgotPasswordDay(email) }))
      throw mailUnavailable();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt !== null) return;
    const token = await this.issueEmailToken(user.id, 'RESET_PASSWORD', PASSWORD_RESET_TTL_MS);
    void this.mail.sendPasswordReset(
      user,
      webLink(this.env.WEB_ORIGIN, user.locale, '/reset-password', token),
    );
  }

  /**
   * Sets the new password and ends every session (a stolen session must not survive a reset). The link
   * proves the user reads that mailbox, so the email counts as confirmed too; an account that was not
   * confirmed before goes over to them as with a code or Google (claimUnconfirmed).
   */
  async resetPassword(token: string, password: string): Promise<User> {
    const row = await this.openEmailToken(token, 'RESET_PASSWORD');
    const now = this.clock.now();
    const passwordHash = await this.passwords.hash(password);
    // All at once: nothing asked for with the old password may come in between, and the link counts only if it
    // is still open then (the account may have moved to another email). If this fails, the link still works.
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, row.userId);
      await this.useEmailToken(row, now, tx);
      const current = await tx.user.findUniqueOrThrow({ where: { id: row.userId } });
      if (current.emailVerifiedAt === null)
        return claimUnconfirmed(tx, current.id, current.email, now, passwordHash);
      await tx.emailToken.updateMany({
        // With the other reset links, a waiting email change goes: whoever asked for it knew the old password.
        where: { userId: row.userId, type: { in: ['RESET_PASSWORD', 'CHANGE_EMAIL'] }, usedAt: null },
        data: { usedAt: now },
      });
      await this.refreshTokens.revokeAllIn(tx, row.userId);
      return tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    });
  }

  /** A new confirmation link, unless the email is already confirmed; 503 when the day's mail is used up. */
  async resendVerification(userId: string, ip: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt !== null) return;
    if (!this.mailLimit.take(ip, 'verify-email')) throw mailUnavailable();
    await this.sendVerification(user);
  }

  /** `user` as it was checked: if the account changed since, `changed()` is thrown (RefreshTokenService.issue). */
  async startSession(user: User, meta: SessionMeta, changed?: () => AppError): Promise<SessionTokens> {
    const refresh = await this.refreshTokens.issue(user.id, meta, user, changed);
    return this.sessionTokens(user, refresh);
  }

  async sessionTokens(user: User, refresh: { token: string; familyId: string }): Promise<SessionTokens> {
    const accessToken = await this.accessTokens.issue(user, refresh.familyId);
    return { accessToken, refreshToken: refresh.token };
  }

  /** Throws 429 once the account had its 5 confirmation emails of the day. */
  async sendVerification(user: User): Promise<void> {
    this.limiter.hit(RATE_LIMITS.verificationMail(user.id));
    const token = await this.issueEmailToken(user.id, 'VERIFY_EMAIL', EMAIL_VERIFICATION_TTL_MS);
    void this.mail.sendVerifyEmail(user, webLink(this.env.WEB_ORIGIN, user.locale, '/verify-email', token));
  }

  private async issueEmailToken(userId: string, type: EmailTokenType, ttlMs: number): Promise<string> {
    const now = this.clock.now();
    const token = randomBytes(32).toString('base64url');
    await this.prisma.emailToken.create({
      data: {
        userId,
        type,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + ttlMs),
        createdAt: now,
      },
    });
    return token;
  }

  /** The row of a link that still works: 410 TOKEN_USED when used before, 410 TOKEN_EXPIRED when too old. */
  private async openEmailToken(token: string, type: EmailTokenType): Promise<EmailToken> {
    const row = await this.prisma.emailToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.type !== type) throw invalidLink();
    if (row.usedAt !== null) throw new AppError('TOKEN_USED', 410);
    if (row.expiresAt <= this.clock.now()) throw new AppError('TOKEN_EXPIRED', 410);
    return row;
  }

  /** Uses the link up, exactly once: of two requests at the same moment one gets 410 TOKEN_USED. */
  private async useEmailToken(
    row: EmailToken,
    now: Date,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    const used = await db.emailToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: now },
    });
    if (used.count === 0) throw new AppError('TOKEN_USED', 410);
  }
}
