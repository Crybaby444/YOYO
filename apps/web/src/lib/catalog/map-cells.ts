import type { CatalogQuery, MapPin } from '@yoyo/shared';
import { toApiSearch } from './params';

/**
 * The results' map: `GET /catalog/map` groups the items of a search into cells of a 0.01° grid and
 * sends each cell's middle, its count and its first (cheapest) few items. A cell is named by its middle.
 */
export const cellKey = (pin: Pick<MapPin, 'lat' | 'lng'>) => `${pin.lat},${pin.lng}`;

/** The cell of every item the map names (a crowded cell names only its cheapest few). */
export function cellsByItem(pins: MapPin[]): Map<string, string> {
  const cells = new Map<string, string>();
  for (const pin of pins) for (const item of pin.items) cells.set(item.id, cellKey(pin));
  return cells;
}

/** The lowest price a day in a cell, in cents. */
export const cheapestCents = (pin: MapPin) => Math.min(...pin.items.map((item) => item.dailyCents));

/** The map's query string: the list's query (same filters, words, category, country) without its page. */
export function mapSearch(query: CatalogQuery): Record<string, string> {
  const rest: Partial<CatalogQuery> = { ...query };
  delete rest.page;
  return toApiSearch(rest as CatalogQuery);
}
