import { cents, quote, WEEKLY_DISCOUNT_FROM_DAYS } from '@yoyo/domain';
import type { AvailableItem, PublicListing, QuoteView } from '@yoyo/shared';

/** A week when the item allows one (so the weekly discount shows), else as close to it as its limits let. */
export function exampleDays(listing: Pick<PublicListing, 'minDays' | 'maxDays'>): number {
  return Math.min(Math.max(WEEKLY_DISCOUNT_FROM_DAYS, listing.minDays), listing.maxDays);
}

/**
 * The item page's Price section: a worked example priced by the domain's own `quote` (the rule the API
 * applies), with the fee a visitor pays now. Nothing is worked out here. Null for an item without a price.
 */
export function examplePrice(item: Pick<AvailableItem, 'listing' | 'booking'>): QuoteView | null {
  const { listing } = item;
  if (listing.dailyCents === null) return null;
  return {
    ...quote({
      pricing: {
        dailyCents: cents(listing.dailyCents),
        weeklyDiscountPercent: listing.weeklyDiscountPercent,
        depositCents: cents(listing.depositCents),
        minDays: listing.minDays,
        maxDays: listing.maxDays,
      },
      days: exampleDays(listing),
      servicePercent: item.booking.servicePercent,
    }),
  };
}
