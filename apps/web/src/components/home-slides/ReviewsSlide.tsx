import type { PublicReview } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { ReviewList } from '@/components/reviews/ReviewList';
import { HOME_REVIEWS_MIN } from '@/lib/home/reviews';
import { HOME_COLS, HomeSlide } from './HomeSlide';

/**
 * What people say: real public reviews only
 * (`homeReviews`), shown as the site shows reviews everywhere (`ReviewList`: the public name, the side, the
 * item, the stars, the words). No portraits and no quote picked by hand; with fewer than three, no block.
 */
export function ReviewsSlide({ reviews }: { reviews: readonly PublicReview[] }) {
  const t = useTranslations('market.reviews');
  if (reviews.length < HOME_REVIEWS_MIN) return null;

  return (
    <HomeSlide id="reviews" ruled labelledBy="home-reviews">
      <h2 id="home-reviews" className={`${HOME_COLS.head} type-section m-0 [overflow-wrap:anywhere]`}>
        {t('title')}
      </h2>
      <div className={HOME_COLS.full}>
        <ReviewList reviews={[...reviews]} />
      </div>
    </HomeSlide>
  );
}
