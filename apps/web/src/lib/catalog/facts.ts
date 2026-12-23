import { slugify, type CatalogItem, type CategoryNode, type Locale } from '@yoyo/shared';
import { allCategories, categoryLink, categoryName, pathTo } from './categories';

/**
 * The facts at the foot of a category page: only what the catalog's own answers
 * can tell. The items of the category (in the page's city) are read cheapest first, at most this many
 * pages; past that the count and the lowest price are still true, the rows that need every item are left out.
 */
export const FACTS_MAX_PAGES = 5;

export type FactsDistrict = {
  name: string;
  slug: string;
  /** The city's slug, when the items say it. */
  city?: string;
  /** The city's name as the items write it (`Rīga`). */
  cityName?: string;
  count: number;
};

export type CategoryFacts = {
  total: number;
  /** The lowest price a day, in cents. */
  lowestCents: number | null;
  /** Items without a deposit; null when not every item was read. */
  withoutDeposit: number | null;
  /** Districts with items, most first; null when not every item was read. */
  districts: FactsDistrict[] | null;
  /** The page's city as its items write it (`Rīga`), when the page names one. */
  place?: string;
};

/** How many pages of the category to read for its facts. */
export function factsPages(total: number, pageSize: number): number {
  return Math.min(FACTS_MAX_PAGES, Math.ceil(total / pageSize));
}

/**
 * The facts of `items` (what was read) out of `total`; nothing when the category is empty. `city`, the page's
 * city slug, is named from the items themselves: the list of places is kept for minutes and may not know a
 * town that has just got its first item.
 */
export function categoryFacts(items: CatalogItem[], total: number, city?: string): CategoryFacts | null {
  if (total <= 0) return null;
  const lowestCents = items.length > 0 ? Math.min(...items.map((one) => one.dailyCents)) : null;
  const named = city ? items.find((one) => one.city && slugify(one.city) === city)?.city : undefined;
  const place = named ? { place: named } : {};
  if (items.length < total) return { total, lowestCents, withoutDeposit: null, districts: null, ...place };
  const districts = new Map<string, FactsDistrict>();
  for (const one of items) {
    const slug = one.district ? slugify(one.district) : '';
    if (slug === '') continue;
    const city = one.city ? slugify(one.city) || undefined : undefined;
    const key = `${city ?? ''}/${slug}`;
    const known = districts.get(key);
    if (known) known.count += 1;
    else
      districts.set(key, {
        name: one.district!,
        slug,
        ...(city ? { city, cityName: one.city! } : {}),
        count: 1,
      });
  }
  return {
    total,
    lowestCents,
    withoutDeposit: items.filter((one) => one.depositCents === 0).length,
    districts: [...districts.values()].sort(
      (a, b) =>
        b.count - a.count || a.name.localeCompare(b.name) || (a.city ?? '').localeCompare(b.city ?? ''),
    ),
    ...place,
  };
}

/**
 * A district as its link reads. On a city page the name alone; on the country view with its city
 * ("Centrs, Rīga"): most towns have a Centrs, and two links must never read the same (WCAG 2.4.4).
 */
export function districtName(district: FactsDistrict, onCityPage: boolean): string {
  return !onCityPage && district.cityName ? `${district.name}, ${district.cityName}` : district.name;
}

/** The category's results in one district (the District pill's own address). */
export function districtHref(path: string, district: FactsDistrict): string {
  const query = new URLSearchParams();
  if (district.city) query.set('city', district.city);
  query.set('district', district.slug);
  return `${path}?${query.toString()}`;
}

/** The other top categories with items (`counts` per category id, as listed; a root adds up its own), each in the page's city. */
export function otherCategories(
  tree: CategoryNode[],
  current: string,
  counts: Readonly<Record<string, number>>,
  locale: Locale,
  city?: string,
): { label: string; href: string }[] {
  const root = pathTo(tree, current)[0];
  const search = city ? `?city=${encodeURIComponent(city)}` : '';
  return tree
    .filter((node) => node.id !== root?.id && allCategories([node]).some((one) => (counts[one.id] ?? 0) > 0))
    .map((node) => ({ label: categoryName(node, locale), href: `${categoryLink(node, locale)}${search}` }));
}
