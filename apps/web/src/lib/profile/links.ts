/** A tab of your own profile: your items (in any status) and your shops (2026-11-19). */
export function myProfileHref(userId: string, tab: 'items' | 'shops' = 'items', status?: string): string {
  const query = new URLSearchParams({ tab });
  if (status) query.set('status', status);
  return `/u/${userId}?${query.toString()}`;
}

/** The two parts of the private Saved page: the items you keep (favourites) and the people you follow. */
export const SAVED_TABS = ['items', 'people'] as const;
export type SavedTab = (typeof SAVED_TABS)[number];

/** Your Saved page (owner D7, 2026-12-11: favourites and follows left the public profile). */
export function savedHref(tab: SavedTab = 'items'): string {
  return `/saved?tab=${tab}`;
}

/**
 * Where an old address of a private list leads now: the profile's former Favourites and Following tabs
 * (`/u/{id}?tab=favorites|following`) and the old `/dashboard/favorites|following`. `null`: not one of them.
 */
export function savedTabOf(oldTab: string | null | undefined): SavedTab | null {
  if (oldTab === 'favorites') return 'items';
  if (oldTab === 'following') return 'people';
  return null;
}
