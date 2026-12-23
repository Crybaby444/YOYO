import { isCountry } from '@yoyo/shared';
import type { CatalogItem, Locale } from '@yoyo/shared';
import type { Listing, ListingPhoto } from '../generated/prisma/client';
import { byPosition, photoUrls, type UrlFor } from '../listings/listing.serializer';
import type { Rating } from '../reviews/reviews.service';

/** A listing as its catalog card shows it. Fields one by one: never the point, the version or review data. */
export function serializeCatalogItem(
  listing: Listing & { photos: ListingPhoto[]; owner: { identityVerifiedAt: Date | null } },
  urlFor: UrlFor,
  rating: Rating = { rating: null, reviewCount: 0 },
): CatalogItem {
  const cover = [...listing.photos].sort(byPosition)[0];
  return {
    id: listing.id,
    title: listing.title ?? '',
    dailyCents: listing.dailyCents ?? 0,
    weeklyDiscountPercent: listing.weeklyDiscountPercent,
    depositCents: listing.depositCents,
    condition: listing.condition,
    city: listing.city,
    district: listing.district,
    // Only the countries Yoyo works in (Baltics since 2026-11-19); anything else reads as not set.
    country: isCountry(listing.country) ? listing.country : null,
    categoryId: listing.categoryId,
    cover: cover ? photoUrls(cover.storageKey, urlFor) : null,
    ownerId: listing.ownerId,
    contentLocale: listing.contentLocale as Locale,
    publishedAt: listing.publishedAt?.toISOString() ?? null,
    rating: rating.rating,
    reviewCount: rating.reviewCount,
    demo: listing.demo,
    ownerVerified: listing.owner.identityVerifiedAt !== null,
    photoCount: listing.photos.length,
  };
}
