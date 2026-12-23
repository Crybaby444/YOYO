/**
 * How a person appears to others (owner, 2026-11-16: "use the username everywhere"): `@username`, or only
 * the first name for an account that has not chosen one yet. The full name stays for the contract, the
 * admin panel and the identity check.
 */
export function publicName(user: { name: string; username: string | null; deletedAt?: Date | null }): string {
  if (user.deletedAt) return 'Deleted user';
  if (user.username) return `@${user.username}`;
  return user.name.trim().split(/\s+/)[0] ?? user.name;
}

/**
 * The first name alone, for the big name on a profile (owner, 2026-12-11, D2: first name big, `@username`
 * small): the first word of the full name, never the surname. Null for a deleted account or an empty name.
 */
export function firstName(user: { name: string; deletedAt?: Date | null }): string | null {
  if (user.deletedAt) return null;
  return user.name.trim().split(/\s+/)[0] || null;
}
