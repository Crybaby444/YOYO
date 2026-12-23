import type { OwnerSummary } from '@yoyo/shared';

/**
 * The two lines of a profile's name (owner, 2026-12-11: the first name big, `@username` small under it).
 * At least one is there: without a first name the handle stands alone, without a username the name does.
 */
export function profileNames(user: Pick<OwnerSummary, 'name' | 'username' | 'firstName'>): {
  first: string | null;
  handle: string | null;
} {
  const handle = user.username ? `@${user.username}` : null;
  const first = user.firstName ?? (user.name === handle ? null : user.name);
  return { first, handle };
}
