'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { PublicProfile, ReviewPage } from '@yoyo/shared';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Sheet } from '@/components/ui/Sheet';
import { openProfileTab } from '@/lib/profile/open-tab';
import { formatScore } from './format';
import { Stars } from './Stars';

const ROWS = [5, 4, 3, 2, 1] as const;

/**
 * Why to trust the person, at a glance (owner, 2026-12-11): the score as the one
 * big figure with its stars, how many gave each number of stars, the reviews and the deals behind it, and the
 * newest review in two lines. The whole card opens the Reviews tab. The page shows it only to a person with
 * reviews; if the reviews did not load (`reviews` null), the score and the counts of the profile stand alone.
 */
export function RatingCard({
  user,
  reviews,
}: {
  user: Pick<PublicProfile['user'], 'id' | 'rating' | 'reviewCount' | 'completedDeals'>;
  reviews: ReviewPage | null;
}) {
  const t = useTranslations('reviews');
  const locale = useLocale();
  const queryClient = useQueryClient();
  const score = reviews?.average ?? user.rating ?? 0;
  const total = reviews?.total ?? user.reviewCount;
  if (total === 0 || score === 0) return null;
  const newest = reviews?.items[0];
  const rated = t('card.rated', { rating: formatScore(score, locale, true) });

  /**
   * The panel (ReviewsFeed, the same query key) starts with the page of reviews already here instead of empty, so
   * the scroll to the tabs has somewhere to go; at once stale (`updatedAt` 0), it asks for the latest itself.
   */
  function open() {
    if (reviews)
      queryClient.setQueryData(
        ['reviews', 'user', user.id],
        (had: unknown) => had ?? { pages: [reviews], pageParams: [1] },
        { updatedAt: 0 },
      );
    openProfileTab('reviews');
  }

  return (
    <Sheet
      as="div"
      data-rating-card=""
      className="group hover:border-ink/40 @container relative w-full min-w-0 transition-colors duration-150"
    >
      <div className="grid gap-5 @xl:grid-cols-2 @xl:items-center @xl:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-5 @xs:gap-6">
            <div aria-hidden="true" className="flex shrink-0 flex-col items-center gap-2.5">
              <span className="font-display text-[4rem] leading-[0.8] font-black tabular-nums">
                {formatScore(score, locale, true)}
              </span>
              <Stars value={score} size={15} />
            </div>
            {reviews?.breakdown && <Breakdown counts={reviews.breakdown} />}
          </div>
          <p className="m-0 flex items-center gap-2 text-sm">
            {/* Named by what it says and shows: "Rated 4.8 out of 5, 12 reviews". It covers the whole card. */}
            <button
              type="button"
              onClick={open}
              className="after:rounded-media font-bold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-3 focus-visible:after:outline-[var(--accent)]"
            >
              <span className="sr-only">{rated}</span> {t('count', { count: total })}
            </button>
            {user.completedDeals > 0 && (
              <>
                <span aria-hidden="true" className="text-ink/60">
                  ·
                </span>
                <span className="text-ink/70">{t('card.deals', { count: user.completedDeals })}</span>
              </>
            )}
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="ease-yoyo -mr-1 ml-auto size-4 shrink-0 fill-none stroke-current [stroke-width:2] transition-transform duration-150 [stroke-linecap:round] [stroke-linejoin:round] group-hover:translate-x-0.5 motion-reduce:transition-none"
            >
              <path d="m9 5 7 7-7 7" />
            </svg>
          </p>
        </div>
        {newest && (
          <figure className="border-ink/15 m-0 flex min-w-0 flex-col gap-1.5 border-t pt-4 @xl:border-t-0 @xl:border-l @xl:py-2 @xl:pl-8">
            <blockquote className="m-0 line-clamp-2 text-[15px] leading-snug [overflow-wrap:anywhere]">
              {t('card.quote', { text: newest.text })}
            </blockquote>
            <figcaption className="text-ink/70 truncate text-sm">
              {newest.author.name}
              {newest.listing?.title ? ` · ${newest.listing.title}` : ''}
            </figcaption>
          </figure>
        )}
      </div>
    </Sheet>
  );
}

/**
 * From 5 stars down to 1: the share of all reviews as a bar and how many there are. A value nobody gave keeps
 * its empty track and no number (owner, D5: zeros only in the stats row); a few among hundreds are still a dot.
 */
function Breakdown({ counts }: { counts: ReviewPage['breakdown'] }) {
  const t = useTranslations('reviews');
  const format = useFormatter();
  const sum = ROWS.reduce((all, stars) => all + counts[stars], 0);
  return (
    <ul className="m-0 grid min-w-0 flex-1 list-none grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2.5 gap-y-1 p-0 text-xs leading-none font-semibold">
      {ROWS.map((stars) => {
        const count = counts[stars];
        return (
          <li
            key={stars}
            aria-hidden={count === 0 || undefined}
            className="col-span-3 grid grid-cols-subgrid items-center"
          >
            <span className="sr-only">{t('card.row', { stars, count })}</span>
            <span aria-hidden="true" className="text-ink/70">
              {stars}
            </span>
            <span aria-hidden="true" className="bg-ink/10 rounded-pill block h-1.5 overflow-hidden">
              {count > 0 && (
                <span
                  data-bar={stars}
                  className="bg-accent rounded-pill block h-full min-w-1.5"
                  style={{ width: `${(count / sum) * 100}%` }}
                />
              )}
            </span>
            <span aria-hidden="true" className="text-ink/70 text-right">
              {count > 0 && format.number(count)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
