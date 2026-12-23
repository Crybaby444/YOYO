'use client';

import type { CatalogItem } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { LISTING_STATUSES } from '@yoyo/shared';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { MyListings, type MyListingsFilter } from '@/components/listings/MyListings';
import { MyShops } from '@/components/shops/MyShops';
import { EmptyState } from '@/components/ui/EmptyState';
import { panelId, tabId, TabTrack } from '@/components/ui/TabTrack';
import { ReviewsFeed } from '@/components/reviews/ReviewsFeed';
import { ShopsGrid } from '@/components/shops/ShopCard';
import { useMyListings } from '@/lib/listings/queries';
import { prefersReducedMotion } from '@/lib/motion';
import { useHideOnScroll } from '@/lib/motion/use-hide-on-scroll';
import { useOpenProfileTab } from '@/lib/profile/open-tab';
import { useUserShops } from '@/lib/shops/queries';
import { useSession } from '@/lib/session/SessionProvider';
import { ItemsGrid } from './ItemsGrid';

/**
 * Your own profile is the public page plus what only you manage (no separate dashboard, 2026-11-19): every
 * item of yours in any status, and your shops to edit. Favourites and the people you follow are private and
 * live on the Saved page (owner D7, 2026-12-11); their old `?tab=` addresses lead there (lib/page-headers.ts).
 */
const TABS = ['items', 'shops', 'reviews'] as const;
type Tab = (typeof TABS)[number];

/**
 * A profile's tabs, each with how many it holds; they stay in view under the header while a long panel
 * scrolls. Nothing empty for show (owner, 2026-11-26, 2026-11-29): anyone sees the person's items, and their
 * shops and reviews when there are some. Your own profile always has shops (to make one) and reviews; its
 * items tab shows every item you have, marked by status, with a row of statuses over it.
 */
export function ProfileTabs({
  listings,
  name,
  userId,
  itemCount = listings.length,
  reviewCount = 0,
}: {
  listings: CatalogItem[];
  name: string;
  userId: string;
  /** How many items they have in all: the API sends the newest 48 (the same number as in the header). */
  itemCount?: number;
  reviewCount?: number;
}) {
  const t = useTranslations('profile');
  const base = useId();
  const { user } = useSession();
  const mine = user?.id === userId;
  const theirShops = useUserShops(userId).data?.length ?? 0;
  const mineAll = useMyListings(mine ? 'ALL' : null).data?.length;
  const has: Record<Tab, boolean> = {
    items: true,
    shops: mine || theirShops > 0,
    reviews: mine || reviewCount > 0,
  };
  // How many each tab holds, beside its name (owner, 2026-11-26: the profile reads at a glance).
  const counts: Record<Tab, number | undefined> = {
    items: mine ? mineAll : itemCount,
    shops: mine ? undefined : theirShops,
    reviews: reviewCount,
  };
  const labels: Record<Tab, string> = {
    items: mine ? t('myItems') : t('itemsTab'),
    shops: t('shops'),
    reviews: t('reviews'),
  };
  const visible = TABS.filter((key) => has[key]);
  const openable = visible.join(' ');

  const [tab, setTabState] = useState<Tab>('items');
  const [status, setStatus] = useState<MyListingsFilter>('ALL');
  const [slides, setSlides] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const headerHidden = useHideOnScroll();

  // `?tab=` and `?status=` open a tab (links from the listing builder, old /dashboard addresses).
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const asked = openable.split(' ').find((key) => key === query.get('tab'));
    const wanted = query.get('status');
    /* eslint-disable react-hooks/set-state-in-effect -- read once from the address after hydration */
    if (asked) setTabState(asked as Tab);
    if (wanted && (LISTING_STATUSES as readonly string[]).includes(wanted))
      setStatus(wanted as MyListingsFilter);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [openable]);

  // Deep in one panel, another one opens from its beginning, not from the same depth. From then on the panels
  // keep a screen's height: while a short or still empty one opens, the page neither shrinks under the reader
  // nor holds on to the footer when the panel fills.
  const [tall, setTall] = useState(false);
  const toStart = useRef(false);
  useLayoutEffect(() => {
    if (toStart.current) root.current?.scrollIntoView?.({ block: 'start' });
    toStart.current = false;
  }, [tab]);

  function setTab(next: Tab) {
    if (next !== tab && (root.current?.getBoundingClientRect().top ?? 0) < 0) {
      toStart.current = true;
      setTall(true);
    }
    setSlides(true);
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    url.searchParams.delete('status');
    window.history.replaceState(window.history.state, '', url);
  }

  // The owner's status row writes itself into the address, so a reload or a shared link opens the same view.
  function rememberStatus(next: MyListingsFilter) {
    const url = new URL(window.location.href);
    if (next === 'ALL') url.searchParams.delete('status');
    else url.searchParams.set('status', next);
    window.history.replaceState(window.history.state, '', url);
  }

  // A block of the page leads here (the rating card): the tab opens and its panel takes the focus.
  useOpenProfileTab((asked) => {
    const next = visible.find((key) => key === asked);
    if (!next) return;
    flushSync(() => {
      setTall(true);
      setTab(next);
    }); // the panel has to be there to take the focus
    document.getElementById(panelId(base, next))?.focus({ preventScroll: true });
    root.current?.scrollIntoView?.({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });

  const panels: Record<Tab, ReactNode> = {
    items: mine ? (
      tab === 'items' && <MyListings key={status} initialStatus={status} onStatusChange={rememberStatus} />
    ) : (
      <ItemsGrid items={listings} total={itemCount} userId={userId} name={name} />
    ),
    shops: tab === 'shops' && (mine ? <MyShops embedded /> : <ShopsGrid userId={userId} />),
    reviews: tab === 'reviews' && (
      <ReviewsFeed
        source={{ kind: 'user', id: userId }}
        empty={<EmptyState headingLevel={2} title={t('noReviewsTitle')} body={t('noReviewsBody')} />}
      />
    ),
  };

  return (
    <div
      ref={root}
      className="flex scroll-mt-[4.75rem] flex-col gap-5 sm:gap-7 lg:scroll-mt-20"
      data-profile-tabs=""
    >
      {/* Under the header while it is there, at the top of the screen once it has gone (SiteHeader hides as you
          scroll down, by the same rule). */}
      <div
        className={`pointer-events-none sticky z-20 transition-[top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          headerHidden ? 'top-1.5' : 'top-[4.5rem] lg:top-[4.75rem]'
        }`}
      >
        <TabTrack
          base={base}
          label={t('tabs', { name })}
          tabs={visible.map((key) => ({ key, label: labels[key], count: counts[key] }))}
          current={tab}
          onChange={setTab}
          slides={slides}
          align="start"
        />
      </div>
      {visible.map((key) => (
        <div
          key={key}
          role="tabpanel"
          id={panelId(base, key)}
          aria-labelledby={tabId(base, key)}
          tabIndex={-1}
          hidden={tab !== key}
          className={`animate-step-in outline-none [--step-from:10px] ${tall ? 'min-h-svh' : ''}`}
        >
          {panels[key]}
        </div>
      ))}
    </div>
  );
}
