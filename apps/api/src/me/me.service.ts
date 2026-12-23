import { Inject, Injectable } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service';
import type { UpdateProfileRequest } from '@yoyo/shared';
import { lockUser } from '../auth/account-claim';
import { AuthService } from '../auth/auth.service';
import type { SessionTokens } from '../auth/cookies';
import { PasswordService } from '../auth/password.service';
import { RefreshTokenService, type SessionMeta } from '../auth/refresh-token.service';
import { CLOCK, type Clock } from '../clock/clock';
import { assertUsernameFree } from '../auth/identity';
import { AppError } from '../common/app-error';
import { Prisma, type User } from '../generated/prisma/client';
import { isUniqueViolation } from '../prisma/unique-violation';
import { ListingsService } from '../listings/listings.service';
import { PrismaService } from '../prisma/prisma.service';

const invalidCredentials = () => new AppError('AUTH_INVALID_CREDENTIALS', 401, 'Wrong password');

@Injectable()
export class MeService {
  constructor(
    private readonly activity: ActivityService,
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly auth: AuthService,
    private readonly listings: ListingsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async updateProfile(userId: string, patch: UpdateProfileRequest): Promise<User> {
    const { adult, dataConsent, username, ...rest } = patch;
    const data: Prisma.UserUpdateInput = { ...rest };
    if (username !== undefined) {
      await assertUsernameFree(this.prisma, username, userId);
      data.username = username;
    }
    if (adult || dataConsent) {
      // Given once (owner, 2026-11-16): a tick already on file keeps its first date.
      const current = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { adultConfirmedAt: true, dataConsentAt: true },
      });
      if (adult && current.adultConfirmedAt === null) data.adultConfirmedAt = this.clock.now();
      if (dataConsent && current.dataConsentAt === null) data.dataConsentAt = this.clock.now();
    }
    try {
      return await this.prisma.user.update({ where: { id: userId }, data });
    } catch (error) {
      if (isUniqueViolation(error) && username !== undefined)
        await assertUsernameFree(this.prisma, username, userId);
      throw error;
    }
  }

  /**
   * Changes the password and ends every session, then opens a fresh one for this device. (The
   * refresh cookie only travels to /auth, so the current session cannot be singled out here.)
   */
  async changePassword(
    userId: string,
    sessionId: string,
    currentPassword: string,
    newPassword: string,
    meta: SessionMeta,
  ): Promise<{ user: User; session: SessionTokens }> {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await this.passwords.verify(current.passwordHash, currentPassword))) throw invalidCredentials();
    const passwordHash = await this.passwords.hash(newPassword);
    // The new password, the end of the old sessions and the new one are a single step, taken only if the
    // password that was checked is still there: the owner of the mailbox, or a reset, may have come first.
    const { user, refresh } = await this.prisma.$transaction(async (tx) => {
      await this.refreshTokens.lockLive(tx, userId, sessionId);
      await assertPasswordStill(tx, userId, current.passwordHash);
      // Whoever asked for a waiting email change knew the old password: it does not outlive it.
      await tx.emailToken.updateMany({
        where: { userId, type: 'CHANGE_EMAIL', usedAt: null },
        data: { usedAt: this.clock.now() },
      });
      await this.refreshTokens.revokeAllIn(tx, userId);
      return {
        user: await tx.user.update({ where: { id: userId }, data: { passwordHash } }),
        refresh: await this.refreshTokens.start(tx, userId, meta),
      };
    });
    return { user, session: await this.auth.sessionTokens(user, refresh) };
  }

  /**
   * Soft delete: the row stays (for records that point at it later), everything personal goes (incl.
   * the block reason and the sessions with their IP addresses and user agents), the email is freed for
   * a new account, and the Google link is removed so it cannot sign back in. Listings never published
   * are deleted with their photo files; the others are archived without their exact point.
   */
  async deleteAccount(userId: string, sessionId: string, password: string | undefined): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (
      user.passwordHash !== null &&
      !(password && (await this.passwords.verify(user.passwordHash, password)))
    ) {
      throw invalidCredentials();
    }
    // Whoever asked may have lost the account since: it is not deleted under its owner.
    await this.erase(userId, async (tx) => {
      await this.refreshTokens.lockLive(tx, userId, sessionId);
      await assertPasswordStill(tx, userId, user.passwordHash);
    });
    this.activity.record(
      'USER_DELETED',
      userId,
      { type: 'USER', id: userId },
      user.username ? `@${user.username}` : '',
    );
  }

  /**
   * The deletion itself, without the password check: the person's own request, or an administrator's (audited
   * there). `allowed` runs first in the same transaction and throws to stop it.
   */
  async erase(userId: string, allowed?: (tx: Prisma.TransactionClient) => Promise<void>): Promise<void> {
    const now = this.clock.now();
    const photoKeys = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      await allowed?.(tx);
      await assertNothingHeld(tx, userId);
      const { email } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
      await tx.emailCode.deleteMany({ where: { email } }); // sign-in codes are kept by address
      await tx.user.update({
        where: { id: userId },
        data: {
          email: `deleted+${userId}@yoyo.invalid`,
          name: 'Deleted user',
          passwordHash: null,
          city: null,
          about: null,
          phone: null,
          phoneVerifiedAt: null,
          emailVerifiedAt: null,
          // Free text an admin wrote about the person; the block itself (blockedAt) stays on record.
          blockedReason: null,
          deletedAt: now,
        },
      });
      await tx.oAuthAccount.deleteMany({ where: { userId } });
      await tx.emailToken.deleteMany({ where: { userId } });
      await tx.phoneCode.deleteMany({ where: { userId } });
      // Ends every session and drops what sessions record about devices (IP address, user agent).
      await tx.refreshToken.deleteMany({ where: { userId } });
      // Listings leave the catalog; the exact point (often a home address) goes.
      return this.listings.removeAllOf(userId, tx);
    });
    await this.listings.forgetFiles(photoKeys);
  }
}

/** 401 unless the account still has the password that was checked. Under its row lock. */
async function assertPasswordStill(
  tx: Prisma.TransactionClient,
  userId: string,
  checked: string | null,
): Promise<void> {
  const { passwordHash } = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (passwordHash !== checked) throw invalidCredentials();
}

/** Deals that still move money or an item: everything but the four endings. */
const OPEN_STATUSES = [
  'REQUESTED',
  'ACCEPTED',
  'PAID',
  'ACTIVE',
  'RETURNED',
  'DAMAGE_CLAIMED',
  'DISPUTED',
] as const;

/**
 * An account cannot go while Yoyo still holds something of it (plan 8 review): an open deal on either
 * side (the other side's money and item depend on it), or money in the wallet (a deleted account can
 * never pay it out). 409 ACTION_NOT_ALLOWED with `details.why`.
 */
async function assertNothingHeld(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const openDeals = await tx.booking.count({
    where: { OR: [{ renterId: userId }, { ownerId: userId }], status: { in: [...OPEN_STATUSES] } },
  });
  if (openDeals > 0) {
    throw new AppError('ACTION_NOT_ALLOWED', 409, 'Finish or cancel your open deals first', undefined, {
      why: 'OPEN_DEALS',
      openDeals,
    });
  }
  const wallet = await tx.ledgerAccount.findUnique({ where: { id: `wallet:${userId}` } });
  if (wallet && wallet.balance > 0) {
    throw new AppError('ACTION_NOT_ALLOWED', 409, 'Pay out the money in your wallet first', undefined, {
      why: 'WALLET_NOT_EMPTY',
      walletCents: wallet.balance,
    });
  }
}
