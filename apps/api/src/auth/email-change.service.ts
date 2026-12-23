import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_LOCALE, isLocale, type EmailChange } from '@yoyo/shared';
import { ActivityService } from '../activity/activity.service';
import { CLOCK, type Clock } from '../clock/clock';
import { AppError, mailUnavailable } from '../common/app-error';
import { RateLimiter } from '../common/rate-limiter';
import { RATE_LIMITS } from '../common/rate-limits';
import { ENV, type Env } from '../config/env';
import type { EmailToken, User } from '../generated/prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { isUniqueViolation } from '../prisma/unique-violation';
import { lockUser } from './account-claim';
import { AccountMailLimit } from './account-mail-limit';
import { PasswordService } from './password.service';
import { hashToken, RefreshTokenService } from './refresh-token.service';
import { TwoFactorService } from './two-factor.service';

/** The link sent to the new address works for 24 hours. */
const EMAIL_CHANGE_TTL_MS = 24 * 3_600_000;

/**
 * One answer for "someone has it" and "it is already yours". Next to the success of a free address it still
 * tells a signed-in person that an account exists, as registration does (409 AUTH_EMAIL_TAKEN).
 */
const addressUnusable = () =>
  new AppError('VALIDATION_FAILED', 400, 'This address cannot be used', {
    newEmail: 'This address cannot be used',
  });
const invalidLink = () =>
  new AppError('VALIDATION_FAILED', 400, 'This link is not valid', { token: 'This link is not valid' });

/**
 * Moving an account to another email. Asking needs the current password, and the code when
 * two-step sign-in is on; the new address gets a link, the current one a notice. Nothing about the account
 * changes until that link is opened: until then the request can be sent again or cancelled.
 *
 * The request is the newest open CHANGE_EMAIL token. Its link is `<random>.<session>`: the hash covers both
 * parts, so the session that asked (the one that stays signed in afterwards) cannot be swapped.
 */
@Injectable()
export class EmailChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly twoFactor: TwoFactorService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly mail: MailService,
    private readonly mailLimit: AccountMailLimit,
    private readonly limiter: RateLimiter,
    private readonly activity: ActivityService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Pick<Env, 'WEB_ORIGIN'>,
  ) {}

  async status(userId: string): Promise<EmailChange> {
    return shown(await this.pending(userId));
  }

  /** Starts the change, replacing one that was waiting. */
  async request(
    userId: string,
    sessionId: string,
    input: { newEmail: string; password: string; code?: string | undefined },
    ip: string,
  ): Promise<EmailChange> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash === null)
      throw new AppError('ACTION_NOT_ALLOWED', 409, 'Set a password first', undefined, {
        why: 'NO_PASSWORD',
      });
    if (!(await this.passwords.verify(user.passwordHash, input.password)))
      throw new AppError('AUTH_INVALID_CREDENTIALS', 401, 'Wrong password');
    if (this.twoFactor.enabled(user) && !input.code) throw new AppError('AUTH_CODE_REQUIRED', 401);
    // Before the code is spent (it works once): a typo in the address must not cost a 30-second wait.
    if (await this.prisma.user.findUnique({ where: { email: input.newEmail }, select: { id: true } }))
      throw addressUnusable();
    // The link, and the notice to the current address: never one without the other.
    if (!this.mailLimit.take(ip, 'confirm-email-change', { mails: 2 })) throw mailUnavailable();
    await this.twoFactor.checkSignIn(user, input.code);

    this.limiter.hit(RATE_LIMITS.emailChange(userId));
    await this.cancel(userId);
    const row = await this.send(user, input.newEmail, sessionId);
    void this.mail.sendEmailChangeNotice(
      user,
      input.newEmail,
      `${this.env.WEB_ORIGIN}${localePrefix(user.locale)}/settings/account`,
    );
    return shown(row);
  }

  /** The link once more, to the same address. Links sent earlier keep working until their own time is up. */
  async resend(userId: string, sessionId: string, ip: string): Promise<EmailChange> {
    const row = await this.pending(userId);
    if (!row?.newEmail) throw new AppError('NOT_FOUND', 404, 'No email change is waiting');
    this.limiter.hit(RATE_LIMITS.emailChangeResend(userId));
    if (!this.mailLimit.take(ip, 'confirm-email-change')) throw mailUnavailable();
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return shown(await this.send(user, row.newEmail, sessionId));
  }

  /** Every open link stops working; the address stays as it is. Nothing waiting: nothing to do. */
  async cancel(userId: string): Promise<void> {
    await this.prisma.emailToken.updateMany({
      where: { userId, type: 'CHANGE_EMAIL', usedAt: null },
      data: { usedAt: this.clock.now() },
    });
  }

  /**
   * The link was opened: the address changes and counts as confirmed, every session ends except the one that
   * asked, and the links mailed to the old address (confirm, reset password) stop working. All or nothing.
   */
  async confirm(token: string): Promise<User> {
    const now = this.clock.now();
    const row = await this.prisma.emailToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { blockedAt: true } } },
    });
    if (!row || row.type !== 'CHANGE_EMAIL' || row.newEmail === null) throw invalidLink();
    if (row.usedAt !== null) throw new AppError('TOKEN_USED', 410);
    if (row.expiresAt <= now) throw new AppError('TOKEN_EXPIRED', 410);
    if (row.user.blockedAt !== null) throw new AppError('AUTH_BLOCKED', 403);
    const { userId, newEmail } = row;
    const sessionId = token.slice(token.indexOf('.') + 1);

    let user: User;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        await lockUser(tx, userId);
        // Conditional write: a double click, or a cancel at the same moment, lets only one through.
        const claimed = await tx.emailToken.updateMany({
          where: { id: row.id, usedAt: null },
          data: { usedAt: now },
        });
        if (claimed.count === 0) throw new AppError('TOKEN_USED', 410);
        const moved = await tx.user.update({
          where: { id: userId },
          data: { email: newEmail, emailVerifiedAt: now },
        });
        await tx.emailToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
        await this.refreshTokens.revokeAllExcept(userId, sessionId, tx);
        return moved;
      });
    } catch (error) {
      // Someone registered the address while the link was waiting; whoever opens it owns that mailbox.
      if (isUniqueViolation(error)) throw new AppError('AUTH_EMAIL_TAKEN', 409);
      throw error;
    }
    this.activity.record('PROFILE_UPDATED', userId, { type: 'USER', id: userId }, 'email');
    return user;
  }

  private pending(userId: string): Promise<EmailToken | null> {
    return this.prisma.emailToken.findFirst({
      where: { userId, type: 'CHANGE_EMAIL', usedAt: null, expiresAt: { gt: this.clock.now() } },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async send(user: User, newEmail: string, sessionId: string): Promise<EmailToken> {
    const now = this.clock.now();
    const token = `${randomBytes(32).toString('base64url')}.${sessionId}`;
    const row = await this.prisma.$transaction(async (tx) => {
      // The session ended while the password was being checked (the account was taken back): no link.
      await this.refreshTokens.lockLive(tx, user.id, sessionId);
      return tx.emailToken.create({
        data: {
          userId: user.id,
          type: 'CHANGE_EMAIL',
          newEmail,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + EMAIL_CHANGE_TTL_MS),
          createdAt: now,
        },
      });
    });
    void this.mail.sendConfirmEmailChange(
      { email: newEmail, name: user.name, locale: user.locale },
      `${this.env.WEB_ORIGIN}${localePrefix(user.locale)}/confirm-email-change?token=${encodeURIComponent(token)}`,
    );
    return row;
  }
}

const localePrefix = (locale: string) => (isLocale(locale) && locale !== DEFAULT_LOCALE ? `/${locale}` : '');

function shown(row: EmailToken | null): EmailChange {
  return {
    pending: row?.newEmail ? { email: row.newEmail, expiresAt: row.expiresAt.toISOString() } : null,
  };
}
