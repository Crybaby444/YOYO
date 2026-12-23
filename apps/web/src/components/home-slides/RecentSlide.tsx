'use client';

import { useTranslations } from 'next-intl';
import { useRecentlyViewed } from '@/lib/catalog/use-recently-viewed';
import { CardRow } from '@/components/catalog/CardRow';
import { HOME_COLS, HomeSlide } from './HomeSlide';

/** One row of cards: four on a computer, two lines of two on a phone. */
const SHOWN = 4;

/**
 * Recently viewed (owner, 2026-11-29: "what was recently viewed"): the things this browser opened, newest
 * first, to come back to, right under Near you. Before this browser opened anything there is no row: what is new
 * is Near you's to show, so the home never says the same thing twice. The recently viewed live here and nowhere
 * else on the site. A quiet row: its heading is a section's, its cards are the catalog's own (owner, 2026-12-11).
 */
export function RecentSlide() {
  const tr = useTranslations('catalog.recent');
  const { items: viewed, forget } = useRecentlyViewed();
  const items = viewed.slice(0, SHOWN);
  if (items.length === 0) return null;

  return (
    <HomeSlide id="recent" ruled labelledBy="home-recent">
      <div
        className={`${HOME_COLS.full} animate-step-in grid grid-cols-1 gap-y-8 [--step-from:12px] lg:grid-cols-subgrid`}
      >
        <h2 id="home-recent" className={`${HOME_COLS.head} type-section m-0 [overflow-wrap:anywhere]`}>
          {tr('title')}
        </h2>
        {/* Clear, on the heading's line at the right (under the cards on a phone). */}
        <div className={`${HOME_COLS.aside} order-last lg:order-none lg:justify-self-end`}>
          <button
            type="button"
            onClick={forget}
            className="text-ink/75 hover:text-ink inline-flex min-h-11 items-center text-sm font-bold underline decoration-1 underline-offset-4 transition-colors sm:min-h-10"
          >
            {tr('clear')}
          </button>
        </div>
        <div className={HOME_COLS.full}>
          <CardRow items={items} align="start" />
        </div>
      </div>
    </HomeSlide>
  );
}
