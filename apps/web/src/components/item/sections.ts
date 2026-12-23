import type { AttributeDef, AvailableItem } from '@yoyo/shared';

/** The item page's sections below its top, in the concept's order. Each is `<section id>`. */
export const SECTION_ORDER = [
  'about',
  'details',
  'rules',
  'price',
  'cancellation',
  'owner',
  'how',
  'availability',
  'reviews',
] as const;

export type SectionId = (typeof SECTION_ORDER)[number];

type SectionsInput = Pick<AvailableItem, 'listing' | 'reviewCount'>;

/** The category's characteristics this listing has a value for (values the category no longer knows are left out). */
export function knownAttributes(
  listing: SectionsInput['listing'],
  attributes: AttributeDef[],
): AttributeDef[] {
  return attributes.filter((def) => {
    const value = listing.attributes[def.key];
    return value !== undefined && value !== '';
  });
}

/**
 * Which sections the page has: only those with something in them (no new data, no empty headings). Price,
 * cancellation, owner, how to rent and availability are there for every item that can be rented.
 */
export function listingSections(item: SectionsInput, attributes: AttributeDef[]): SectionId[] {
  const { listing } = item;
  const has: Record<SectionId, boolean> = {
    about: Boolean(listing.description?.trim()),
    details: Boolean(listing.condition) || knownAttributes(listing, attributes).length > 0,
    rules:
      listing.rules.preset.length + listing.rules.custom.length > 0 ||
      Boolean(listing.city || listing.district),
    price: true,
    cancellation: true,
    owner: true,
    how: true,
    availability: true,
    reviews: item.reviewCount > 0,
  };
  return SECTION_ORDER.filter((id) => has[id]);
}
