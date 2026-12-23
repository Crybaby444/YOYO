'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { CARD_CELL } from '@/components/catalog/CardRow';
import { ListingCard } from '@/components/catalog/ListingCard';
import { FollowingView } from '@/components/people/FollowingView';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { panelId, tabId, TabTrack } from '@/components/ui/TabTrack';
import { useFavorites } from '@/lib/catalog/use-favorites';
import { useErrorText } from '@/lib/forms/error-text';
import { useFollowing } from '@/lib/people/queries';
import { SAVED_TABS, type SavedTab } from '@/lib/profile/links';

/**
 * The Saved page's two parts (owner D7, 2026-12-11): Items, what you keep with the heart, and People, who you
 * follow with what they listed lately. `?tab=items|people` opens one (the old profile tabs lead here).
 */
export function SavedView() {
  const t = useTranslations('saved');
  const base = useId();
  const favorites = useFavorites();
  const following = useFollowing();
  const [tab, setTabState] = useState<SavedTab>('items');
  const [slides, setSlides] = useState(false);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('tab');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address after hydration
    if (asked && (SAVED_TABS as readonly string[]).includes(asked)) setTabState(asked as SavedTab);
  }, []);

  function setTab(next: SavedTab) {
    setSlides(true);
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url);
  }

  const labels: Record<SavedTab, string> = { items: t('items'), people: t('people') };
  const counts: Record<SavedTab, number | undefined> = {
    items: favorites.data?.length,
    people: following.data?.length,
  };
  const panels: Record<SavedTab, ReactNode> = {
    items: <SavedItems query={favorites} />,
    people: tab === 'people' && <FollowingView embedded />,
  };

  return (
    <div className="flex flex-col gap-6 sm:gap-8" data-saved="">
      <TabTrack
        base={base}
        label={t('tabs')}
        tabs={SAVED_TABS.map((key) => ({ key, label: labels[key], count: counts[key] }))}
        current={tab}
        onChange={setTab}
        slides={slides}
      />
      {SAVED_TABS.map((key) => (
        <div
          key={key}
          role="tabpanel"
          id={panelId(base, key)}
          aria-labelledby={tabId(base, key)}
          tabIndex={-1}
          hidden={tab !== key}
          className="animate-step-in outline-none [--step-from:10px]"
        >
          {panels[key]}
        </div>
      ))}
    </div>
  );
}

/** The items you saved, as the catalog shows them; one no longer for rent says so on its card. */
function SavedItems({ query }: { query: ReturnType<typeof useFavorites> }) {
  const t = useTranslations('saved');
  const errorText = useErrorText();
  if (query.isPending)
    return (
      <ul
        aria-busy="true"
        className="m-0 flex w-full list-none flex-wrap gap-x-3 gap-y-8 p-0 sm:justify-center sm:gap-x-4"
      >
        {[0, 1, 2, 3].map((key) => (
          <li key={key} aria-hidden="true" className={CARD_CELL}>
            <div className="bg-ink/10 rounded-media aspect-[4/3] animate-pulse" />
            <div className="bg-ink/10 rounded-pill mt-3 h-4 w-2/3 animate-pulse" />
          </li>
        ))}
      </ul>
    );
  if (query.isError)
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
        <p className="m-0 font-bold">{t('loadFailed')}</p>
        <p className="text-ink/70 m-0">{errorText(query.error)}</p>
        <Button variant="ghost" onClick={() => void query.refetch()}>
          {t('retry')}
        </Button>
      </div>
    );
  const items = query.data;
  if (items.length === 0)
    return (
      <EmptyState
        headingLevel={2}
        title={t('noItemsTitle')}
        body={t('noItemsBody')}
        action={<Button href="/c">{t('browse')}</Button>}
      />
    );
  return (
    <ul className="m-0 flex w-full list-none flex-wrap gap-x-3 gap-y-8 p-0 text-left sm:justify-center sm:gap-x-4">
      {items.map((item, index) => (
        <li key={item.id} className={CARD_CELL}>
          <ListingCard item={item} eager={index < 4} unavailable={!item.available} headingLevel={2} />
        </li>
      ))}
    </ul>
  );
}
