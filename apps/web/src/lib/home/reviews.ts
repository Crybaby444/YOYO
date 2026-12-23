import type { CatalogItem, PublicReview, ReviewPage } from '@yoyo/shared';

/** How many reviews "What people say" shows, and the fewest it needs to be shown at all. */
export const HOME_REVIEWS = 4;
export const HOME_REVIEWS_MIN = 3;
/** At most this many listings are asked for their reviews on one render of the home. */
export const HOME_REVIEW_SOURCES = 6;

type Loaded<T> = { ok: true; data: T } | { ok: false; status: number };

/**
 * What people say: real public reviews only, from the endpoint the item page already reads
 * (`GET /catalog/listings/{id}/reviews`, renters' reviews of an item, newest first). The API has no site-wide
 * list, so the reviews come from the listings of the home's own newest page that have any (`reviewCount`), at
 * most a few of them, and the newest across them are shown. Fewer than three: none, and the block is hidden.
 * Nothing is invented, reworded or picked by hand.
 */
export async function homeReviews(
  items: readonly CatalogItem[],
  load: (listingId: string) => Promise<Loaded<ReviewPage>>,
): Promise<PublicReview[]> {
  const sources = items.filter((item) => item.reviewCount > 0).slice(0, HOME_REVIEW_SOURCES);
  const pages = await Promise.all(sources.map((item) => load(item.id)));
  const seen = new Set<string>();
  const reviews = pages
    .flatMap((page) => (page.ok ? page.data.items : []))
    .filter((review) => !seen.has(review.id) && seen.add(review.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
    .slice(0, HOME_REVIEWS);
  return reviews.length >= HOME_REVIEWS_MIN ? reviews : [];
}
