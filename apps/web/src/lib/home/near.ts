import type { CatalogItem } from '@yoyo/shared';

/** How many things "Near you" lists as rows under the big one. */
export const NEAR_ROWS = 5;

/**
 * "Near you": the newest things of the catalog, as the API gives them (`GET /catalog/listings?sort=new`).
 * The big one is the newest that has a photo (else simply the newest); the next few follow as rows. Nothing is
 * picked by hand, reordered for looks or made up: with an empty catalog there is no block.
 */
export function nearItems(items: readonly CatalogItem[]): {
  feature: CatalogItem | null;
  rows: CatalogItem[];
} {
  const feature = items.find((item) => item.cover?.card) ?? items[0] ?? null;
  return { feature, rows: items.filter((item) => item !== feature).slice(0, NEAR_ROWS) };
}

/** Where a thing is, as a person says it: the district and the city, or what of them is known. */
export const placeOf = (item: Pick<CatalogItem, 'district' | 'city'>): string | null =>
  [item.district, item.city].filter(Boolean).join(', ') || null;
