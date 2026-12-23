'use client';

import type { PublicReview } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { initials } from '@/components/item/OwnerCard';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { dateLocale } from '@/lib/deals/dates';
import { listingPath } from '@/lib/seo';
import { Stars } from './Stars';

/**
 * Reviews between hairlines: who, from which side and about which item, the stars and when, the words. Where
 * the column is wide, two side by side. `showItem` is for an item's own page, where the side is told about the
 * item and the renter's stars for it are shown; everywhere else the item is named and leads to its page.
 */
export function ReviewList({ reviews, showItem = false }: { reviews: PublicReview[]; showItem?: boolean }) {
  const t = useTranslations('reviews');
  const locale = useLocale();
  // A moment, in the market's time zone (a review written at 00:20 in Riga is that day's, not the day before).
  const date = new Intl.DateTimeFormat(dateLocale(locale), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Riga',
  });
  return (
    <div className="@container">
      <ul className={`m-0 grid list-none gap-x-12 p-0 ${reviews.length > 1 ? '@4xl:grid-cols-2' : ''}`}>
        {reviews.map((review) => (
          <li key={review.id} className="border-ink/15 flex min-w-0 flex-col gap-3 border-t py-6">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="bg-canvas text-ink ring-ink font-display grid size-11 shrink-0 place-items-center rounded-full text-xl leading-none font-black ring-[1.5px]"
              >
                {initials(review.author.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="m-0 leading-snug font-bold [overflow-wrap:anywhere]">{review.author.name}</p>
                <p className="text-ink/70 m-0 text-sm leading-snug [overflow-wrap:anywhere]">
                  {showItem ? t(`roleItem.${review.authorRole}`) : t(`role.${review.authorRole}`)}
                  {!showItem && review.listing?.title && (
                    <>
                      {' · '}
                      <TransitionLink
                        href={listingPath(review.listing.id, review.listing.title)}
                        className="text-ink decoration-ink/35 font-semibold underline underline-offset-4"
                        data-review-item=""
                      >
                        {review.listing.title}
                      </TransitionLink>
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Stars value={review.rating} size={16} />
              <time dateTime={review.createdAt} className="text-ink/70 text-sm tabular-nums">
                {date.format(new Date(review.createdAt))}
              </time>
              {showItem && review.itemRating !== null ? (
                <span className="text-ink/75 inline-flex items-center gap-2 text-sm">
                  {t('itemStars')} <Stars value={review.itemRating} size={12} />
                </span>
              ) : null}
            </div>
            <p className="max-w-read m-0 leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">
              {review.text}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
