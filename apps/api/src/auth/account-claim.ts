import { AppError } from '../common/app-error';
import type { Prisma, User } from '../generated/prisma/client';

/**
 * Holds the account's row until the transaction ends. Sessions and email links point at that row, so none can
 * be added meanwhile, and one being added right now is waited for: what the transaction then ends is all there is.
 */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

/**
 * The lock for a session that starts or is renewed. Such requests of one account take turns with each other and
 * with lockUser, first come, first served; the person's other requests go on meanwhile. It is not FOR KEY SHARE,
 * which renewals can hold together: one after another without a break, they kept the owner of the mailbox waiting
 * until the take-over failed.
 */
export async function lockForSession(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
}

/**
 * What an account that never confirmed its email must not carry over to the owner of the mailbox: ways in
 * (two-step sign-in would shut the owner out) and what a stranger proved about themselves (their phone, their
 * identity, the Stripe account they are paid to). The password is each caller's to set.
 */
export const UNPROVEN = {
  totpSecret: null,
  totpEnabledAt: null,
  totpLastStep: null,
  phone: null,
  phoneVerifiedAt: null,
  identityVerifiedAt: null,
  stripeAccountId: null,
} as const satisfies Prisma.UserUpdateInput;

/**
 * Somebody just proved they read `email` (a code, Google, Apple, a reset link), and the account with that
 * address was never confirmed: whoever registered it may be a stranger. In the caller's transaction the account
 * becomes the mailbox owner's: confirmed, with `passwordHash` (null: none) instead of the old one, every session
 * ended and every email link used up, a waiting email change included.
 */
export async function claimUnconfirmed(
  tx: Prisma.TransactionClient,
  userId: string,
  email: string,
  now: Date,
  passwordHash: string | null = null,
): Promise<User> {
  await lockUser(tx, userId);
  const current = await tx.user.findUniqueOrThrow({ where: { id: userId } });
  // Moved to another address a moment ago: it is not the account of this mailbox any more.
  if (current.email !== email)
    throw new AppError('TOKEN_EXPIRED', 410, 'This account changed a moment ago; start again');
  await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  await tx.emailToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
  await tx.phoneCode.deleteMany({ where: { userId } });
  await tx.identityCheck.deleteMany({ where: { userId, status: 'PENDING' } });
  return tx.user.update({
    where: { id: userId },
    data: { ...UNPROVEN, passwordHash, emailVerifiedAt: now },
  });
}
