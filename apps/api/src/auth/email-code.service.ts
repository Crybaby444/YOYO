import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_LOCALE, type EmailCodeRegisterRequest, type Locale } from '@yoyo/shared';
import { ActivityService } from '../activity/activity.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { CLOCK, type Clock } from '../clock/clock';
import { AppError, mailDayLimit, mailUnavailable } from '../common/app-error';
import { ENV, type Env } from '../config/env';
import type { Prisma, User } from '../generated/prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { isUniqueViolation } from '../prisma/unique-violation';
import { claimUnconfirmed, lockUser } from './account-claim';
import { AccountMailLimit } from './account-mail-limit';
import { generateUsername } from './identity';
import { hashToken } from './refresh-token.service';
import { TwoFactorService } from './two-factor.service';

const MINUTE = 60_000;
/** A sign-in code works for 10 minutes. */
export const EMAIL_CODE_TTL_MS = 10 * MINUTE;
/** Five tries per code, right or wrong; then it is dead and a new one must be asked for. */
export const EMAIL_CODE_MAX_ATTEMPTS = 5;
/**
 * Codes one address may get in 24 hours, so at most five times as many guesses: 10 from anywhere, and 10 more
 * for a browser that signed in to the account before, so a stranger who uses up the first ten shuts nobody out.
 */
const CODES_PER_DAY = 10;
const CODES_PER_DAY_KNOWN = 20;
const DAY = 24 * 60 * MINUTE;
/** After the right code, a new address has this long to say who they are (step 3). */
export const SIGN_UP_TICKET_TTL_MS = 30 * MINUTE;

const expired = () => new AppError('TOKEN_EXPIRED', 410, 'This code is no longer valid; ask for a new one');
const ticketExpired = () => new AppError('TOKEN_EXPIRED', 410, 'Start again: ask for a new code');

export type EmailCodeResult =
  { status: 'signed-in'; user: User } | { status: 'new'; ticket: string; expiresAt: Date };

/**
 * Sign-in and sign-up with a 6-digit code sent by email. One flow for everybody: the code goes out
 * whether or not the address has an account, and every answer before the right code is the same for both.
 * Codes are crypto-random, kept as a keyed hash, compared in constant time, and work once, for 10 minutes and
 * 5 tries; a new code kills the old one. The right code signs an account in, or gives a new address a
 * single-use ticket that creates the account (the address is proven by then).
 */
@Injectable()
export class EmailCodeService {
  private readonly key: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly mailLimit: AccountMailLimit,
    private readonly twoFactor: TwoFactorService,
    private readonly activity: ActivityService,
    private readonly analytics: AnalyticsService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) env: Pick<Env, 'JWT_SECRET'>,
  ) {
    this.key = Buffer.from(`email-code:${env.JWT_SECRET}`);
  }

  /**
   * A fresh code to `email` (any earlier one of the address stops working). Says nothing about the account:
   * 429 MAIL_DAY_LIMIT and 503 MAIL_UNAVAILABLE count codes, whoever has the address. Both are counted from the
   * table, so a restart does not start the day again; rows older than that go here. `known`: this browser
   * signed in to the account before; `ip`: who asks (AccountMailLimit).
   */
  async send(
    email: string,
    locale: Locale | undefined,
    { ip, known }: { ip: string; known: boolean },
  ): Promise<void> {
    const now = this.clock.now();
    const dayAgo = new Date(now.getTime() - DAY);
    await this.prisma.emailCode.deleteMany({ where: { createdAt: { lte: dayAgo } } });
    const [toAddress, toAll] = await Promise.all([
      this.prisma.emailCode.count({ where: { email } }),
      this.prisma.emailCode.count(),
    ]);
    if (toAddress >= (known ? CODES_PER_DAY_KNOWN : CODES_PER_DAY)) throw mailDayLimit();
    const room =
      toAll < this.mail.ceiling('sign-in-code', known) && this.mailLimit.take(ip, 'sign-in-code', { known });
    const mail = room ? this.mail.signInCodeSender(known) : null;
    if (!mail) throw mailUnavailable();
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const account = await this.prisma.user.findUnique({ where: { email }, select: { locale: true } });
    await this.prisma.$transaction([
      this.prisma.emailCode.updateMany({ where: { email, consumedAt: null }, data: { consumedAt: now } }),
      this.prisma.emailCode.create({
        data: {
          email,
          codeHash: this.hash(email, code),
          expiresAt: new Date(now.getTime() + EMAIL_CODE_TTL_MS),
          createdAt: now,
        },
      }),
    ]);
    void mail({ email, locale: locale ?? account?.locale ?? DEFAULT_LOCALE }, code);
  }

  /**
   * Checks the code. Wrong → 400 AUTH_CODE_INVALID with `attemptsLeft`; the fifth try, an old, used or
   * missing code → 410 TOKEN_EXPIRED. Right → the account (signed in by the caller), or a ticket for a new
   * address. An account with two-step sign-in needs `totp` too (401 AUTH_CODE_REQUIRED without it); the
   * email code stays alive for that second request but each request is one of its five tries.
   */
  async verify(email: string, code: string, totp: string | undefined): Promise<EmailCodeResult> {
    const now = this.clock.now();
    const pending = await this.prisma.emailCode.findFirst({
      where: { email, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!pending || pending.expiresAt <= now) throw expired();
    // Counted before comparing, so parallel guesses can't go past five.
    const counted = await this.prisma.emailCode.updateMany({
      where: { id: pending.id, consumedAt: null, attempts: { lt: EMAIL_CODE_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count === 0) throw expired();
    const attempts = pending.attempts + 1;

    if (!this.matches(pending.codeHash, email, code)) {
      if (attempts >= EMAIL_CODE_MAX_ATTEMPTS) {
        await this.consume(pending.id, now);
        throw expired();
      }
      throw new AppError('AUTH_CODE_INVALID', 400, 'Wrong code', undefined, {
        attemptsLeft: EMAIL_CODE_MAX_ATTEMPTS - attempts,
      });
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.deletedAt === null) {
      if (user.blockedAt !== null) {
        await this.consume(pending.id, now);
        throw new AppError('AUTH_BLOCKED', 403);
      }
      let signedIn = user;
      if (user.emailVerifiedAt === null) {
        // Whoever registered this address never proved the mailbox; the code just did. Two-step sign-in on such
        // an account is not the mailbox owner's and goes with the rest. If this fails, the code still works.
        signedIn = await this.prisma.$transaction(async (tx) => {
          await lockUser(tx, user.id);
          if (!(await this.consume(pending.id, now, tx))) throw expired();
          return claimUnconfirmed(tx, user.id, email, now);
        });
      } else {
        await this.twoFactor.checkSignIn(user, totp);
        if (!(await this.consume(pending.id, now))) throw expired();
      }
      this.activity.record('USER_SIGNED_IN', user.id, null, 'email-code');
      return { status: 'signed-in', user: signedIn };
    }

    const ticket = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + SIGN_UP_TICKET_TTL_MS);
    const claimed = await this.prisma.emailCode.updateMany({
      where: { id: pending.id, consumedAt: null },
      data: { consumedAt: now, ticketHash: hashToken(ticket), ticketExpiresAt: expiresAt },
    });
    if (claimed.count === 0) throw expired();
    return { status: 'new', ticket, expiresAt };
  }

  /** Step 3: the ticket from verify() and who they are → the account, its email already confirmed. */
  async register(input: EmailCodeRegisterRequest): Promise<User> {
    const now = this.clock.now();
    const row = await this.prisma.emailCode.findUnique({ where: { ticketHash: hashToken(input.ticket) } });
    if (!row || row.ticketUsedAt !== null || !row.ticketExpiresAt || row.ticketExpiresAt <= now)
      throw ticketExpired();
    if (await this.prisma.user.findUnique({ where: { email: row.email }, select: { id: true } }))
      throw new AppError('AUTH_EMAIL_TAKEN', 409);
    const won = await this.prisma.emailCode.updateMany({
      where: { id: row.id, ticketUsedAt: null },
      data: { ticketUsedAt: now },
    });
    if (won.count === 0) throw ticketExpired();

    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          email: row.email,
          name: input.name.split(/\s+/).filter(Boolean).join(' '),
          // From the email, as for Google sign-ups; it can be changed in Settings → Profile.
          username: await generateUsername(this.prisma, row.email.split('@')[0] ?? 'user'),
          adultConfirmedAt: now,
          dataConsentAt: now,
          emailVerifiedAt: now,
          locale: input.locale ?? DEFAULT_LOCALE,
          createdAt: now,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError('AUTH_EMAIL_TAKEN', 409);
      throw error;
    }
    this.activity.record(
      'USER_REGISTERED',
      user.id,
      { type: 'USER', id: user.id },
      user.username ? `@${user.username}` : user.name,
    );
    await this.analytics.count('FUNNEL', 'SIGNUP');
    return user;
  }

  private async consume(id: string, now: Date, db: Prisma.TransactionClient = this.prisma): Promise<boolean> {
    const done = await db.emailCode.updateMany({
      where: { id, consumedAt: null },
      data: { consumedAt: now },
    });
    return done.count === 1;
  }

  /** HMAC-SHA256 of the address and the code: a database copy alone can't be tried against all million codes. */
  private hash(email: string, code: string): string {
    return createHmac('sha256', this.key).update(`${email}\n${code}`).digest('hex');
  }

  private matches(stored: string, email: string, code: string): boolean {
    const given = Buffer.from(this.hash(email, code), 'hex');
    const expected = Buffer.from(stored, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
}
