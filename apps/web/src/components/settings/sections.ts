import type { PublicUser } from '@yoyo/shared';

/**
 * The four sections of the settings, in the order the rail and the phone list show them.
 * Profile is what others see; Account is the account itself (email, language, identity check, data);
 * Security is signing in; Notifications is which emails come.
 */
export const SETTINGS_SECTIONS = [
  { key: 'profile', href: '/settings/profile' },
  { key: 'account', href: '/settings/account' },
  { key: 'security', href: '/settings/security' },
  { key: 'notifications', href: '/settings/notifications' },
] as const;

export type SettingsSectionKey = (typeof SETTINGS_SECTIONS)[number]['key'];
export type SettingsSectionLink = (typeof SETTINGS_SECTIONS)[number];

/**
 * The sections a user can open. An administrator's account is for the admin panel only and may stay on the
 * password settings alone (lib/session/admin-only.ts), so the others are not offered to it.
 */
export function sectionsFor(user: Pick<PublicUser, 'role'> | null): readonly SettingsSectionLink[] {
  return user?.role === 'ADMIN' ? SETTINGS_SECTIONS.filter((s) => s.key === 'security') : SETTINGS_SECTIONS;
}

/**
 * Old anchors of the one-page settings (before the four sections) and the section page that holds them now:
 * a notification about a refused identity check still links to `/settings#identity`.
 */
const OLD_ANCHORS: Record<string, string> = {
  identity: '/settings/account#identity',
};

export function oldAnchorTarget(hash: string): string | null {
  return OLD_ANCHORS[hash.replace(/^#/, '')] ?? null;
}

/** How the person appears to others: `@username`, or the first name before one is chosen (api public-name.ts). */
export function publicNameOf(user: Pick<PublicUser, 'name' | 'username'>): string {
  if (user.username) return `@${user.username}`;
  return user.name.trim().split(/\s+/)[0] ?? user.name;
}

/**
 * Whether the person has given what renting and lending need: a username and the two ticks (18 or older,
 * the data consent). The API asks the same (409 PROFILE_INCOMPLETE). Staff never rent or lend.
 */
export function profileFinished(
  user: Pick<PublicUser, 'username' | 'adultConfirmed' | 'dataConsent' | 'role'>,
): boolean {
  return user.role === 'ADMIN' || Boolean(user.username && user.adultConfirmed && user.dataConsent);
}

/**
 * Where to finish the profile renting and lending need: the username is chosen in Settings → Profile, the
 * two ticks (18 or older, the data consent) are given in Settings → Account. `back` is the page to come back
 * to once it is done (useReturnToAsker).
 */
export function completeProfileHref(
  user: Pick<PublicUser, 'username' | 'adultConfirmed' | 'dataConsent'>,
  back?: string,
): string {
  const next = back ? `?next=${encodeURIComponent(back)}` : '';
  if (!user.username) return `/settings/profile${next}`;
  return `/settings/account${next}#consents`;
}
