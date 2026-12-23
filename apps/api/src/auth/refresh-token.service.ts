import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock';
import { AppError } from '../common/app-error';
import { RateLimiter } from '../common/rate-limiter';
import { RATE_LIMITS } from '../common/rate-limits';
import type { Prisma, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockForSession, lockUser } from './account-claim';

/** Refresh tokens (sessions) live 30 days from their last rotation. */
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

interface IssuedRefreshToken {
  token: string;
  expiresAt: Date;
  /** The session the token belongs to; access tokens carry it as `sid`. */
  familyId: string;
}

/** SHA-256 (hex) of an opaque token: the only form in which tokens are stored. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const unauthenticated = () => new AppError('AUTH_UNAUTHENTICATED', 401);

/**
 * Opaque refresh tokens with rotation. Every rotation replaces the token with a new one of the same
 * family; presenting a token that was already rotated (or revoked) means it was copied, so the whole
 * family — the thief's and the owner's session alike — is revoked.
 */
@Injectable()
export class RefreshTokenService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly limiter: RateLimiter,
  ) {}

  /**
   * Starts a new session. `checked`: the account as it was when its password, code or Google identity was
   * checked. If it was taken back, given another password or email, blocked or deleted since, there is no
   * session but `changed()` thrown. Asked under the account's row lock, so whoever changes the account
   * and ends its sessions comes wholly before (seen here) or after (ends this one too).
   */
  async issue(
    userId: string,
    meta: SessionMeta,
    checked?: User,
    changed: () => AppError = unauthenticated,
  ): Promise<IssuedRefreshToken> {
    return this.prisma.$transaction(async (tx) => {
      if (checked) {
        await lockForSession(tx, userId);
        const now = await tx.user.findUnique({ where: { id: userId } });
        if (
          !now ||
          now.passwordHash !== checked.passwordHash ||
          now.email !== checked.email ||
          now.blockedAt !== null ||
          now.deletedAt !== null
        )
          throw changed();
      }
      return this.start(tx, userId, meta);
    });
  }

  /** A new session inside the caller's transaction, which holds the account's row. */
  async start(tx: Prisma.TransactionClient, userId: string, meta: SessionMeta): Promise<IssuedRefreshToken> {
    const { token, expiresAt, familyId } = await this.create(tx, userId, meta, randomUUID());
    return { token, expiresAt, familyId };
  }

  /**
   * Holds the account's row, and throws 401 unless the session that sent the request is still alive. AuthGuard
   * asked when the request came in; by the time it writes, the account may have gone back to its owner.
   */
  async lockLive(tx: Prisma.TransactionClient, userId: string, familyId: string): Promise<void> {
    await lockUser(tx, userId);
    if (!(await this.isLive(userId, familyId, tx))) throw unauthenticated();
  }

  /**
   * Swaps a live token for a new one; throws 401 AUTH_UNAUTHENTICATED for anything else, and 429 when the
   * account renews too often: the token stays as it is and works later. `user` is the account
   * as it was at that moment, before anybody who takes it over and ends this session.
   */
  async rotate(
    token: string,
    meta: SessionMeta,
  ): Promise<IssuedRefreshToken & { userId: string; user: User }> {
    const now = this.clock.now();
    const current = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!current) throw unauthenticated();
    if (current.revokedAt !== null || current.replacedById !== null) {
      await this.revokeFamilyId(current.familyId);
      throw unauthenticated();
    }
    if (current.expiresAt <= now) throw unauthenticated();
    // Before the account's row is asked for. Only live tokens count, so nobody else can use up the limit.
    this.limiter.hit(RATE_LIMITS.refresh(current.userId));

    const next = await this.prisma.$transaction(async (tx) => {
      // First the account's row, as whoever ends all its sessions does: this renewal is wholly before or after.
      await lockForSession(tx, current.userId);
      // Claim the token first: of two rotations racing on one token, only one can win.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (claimed.count === 0) return null;
      const created = await this.create(tx, current.userId, meta, current.familyId);
      await tx.refreshToken.update({ where: { id: current.id }, data: { replacedById: created.id } });
      return { ...created, user: await tx.user.findUniqueOrThrow({ where: { id: current.userId } }) };
    });
    if (!next) {
      // The other rotation won, so this token was presented twice: treat it as reuse.
      await this.revokeFamilyId(current.familyId);
      throw unauthenticated();
    }
    const { user, token: renewed, expiresAt, familyId } = next;
    return { userId: user.id, user, token: renewed, expiresAt, familyId };
  }

  /**
   * Whether the session still has a live (not revoked, not expired) refresh token. Every way of ending
   * a session revokes its refresh tokens, so this is what tells the auth guard the session is over.
   */
  async isLive(
    userId: string,
    familyId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const live = await db.refreshToken.findFirst({
      where: { familyId, userId, revokedAt: null, expiresAt: { gt: this.clock.now() } },
      select: { id: true },
    });
    return live !== null;
  }

  /** Ends the session the token belongs to (logout). Unknown tokens are ignored. */
  async revokeFamily(token: string): Promise<void> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (row) await this.revokeFamilyId(row.familyId);
  }

  /** Ends every session of a user (logout everywhere, password reset), one being renewed right now included. */
  async revokeAll(userId: string): Promise<void> {
    await this.prisma.$transaction((tx) => this.revokeAllIn(tx, userId));
  }

  async revokeAllIn(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await lockUser(tx, userId);
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: this.clock.now() },
    });
  }

  /** Ends every session of a user but one (the email changed: the device that asked for it stays in). */
  async revokeAllExcept(
    userId: string,
    familyId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await db.refreshToken.updateMany({
      where: { userId, revokedAt: null, familyId: { not: familyId } },
      data: { revokedAt: this.clock.now() },
    });
  }

  private async revokeFamilyId(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: this.clock.now() },
    });
  }

  private async create(
    db: Prisma.TransactionClient,
    userId: string,
    meta: SessionMeta,
    familyId: string,
  ): Promise<IssuedRefreshToken & { id: string }> {
    const now = this.clock.now();
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
    const row = await db.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: hashToken(token),
        expiresAt,
        userAgent: meta.userAgent?.slice(0, 512) ?? null,
        ip: meta.ip?.slice(0, 64) ?? null,
        createdAt: now,
      },
    });
    return { id: row.id, token, expiresAt, familyId };
  }
}
