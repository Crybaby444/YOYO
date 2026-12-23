'use client';

import { useQueryClient } from '@tanstack/react-query';
import { type ListingStatus } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { CARD_CELL } from '@/components/catalog/CardRow';
import { ITEMS_STEP } from '@/components/profile/ItemsGrid';
import { Button } from '@/components/ui/Button';
import { ChoicePills } from '@/components/ui/ChoicePills';
import { EmptyState } from '@/components/ui/EmptyState';
import { Link } from '@/i18n/navigation';
import { useErrorText } from '@/lib/forms/error-text';
import { useMyListings } from '@/lib/listings/queries';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';
import type { ListingAction } from './ListingActions';
import { OwnItemTile } from './OwnItemTile';

export type MyListingsFilter = ListingStatus | 'ALL';
/**
 * What needs you first (owner, 2026-11-16): rejected, drafts, then live and hidden. No "in review": listings
 * go live without review (owner, 2026-12-18); one left from the old queue shows under All, at the end.
 */
const ORDER: ListingStatus[] = ['REJECTED', 'DRAFT', 'PUBLISHED', 'HIDDEN'];
const rank = (l: { status: ListingStatus }) => {
  const at = ORDER.indexOf(l.status);
  return at === -1 ? ORDER.length : at;
};

/**
 * Your items on your own profile: the same square grid a visitor sees, two to a line on a
 * phone and four on a laptop, but with every item you have, each not-live one marked on its photo, and a "…"
 * menu on each. A row of statuses above it (only the ones you have, and Deleted, asked for only when chosen)
 * narrows the grid; `?status=` opens it on one. Only the owner ever sees this.
 */
export function MyListings({
  initialStatus,
  onStatusChange,
}: {
  initialStatus: MyListingsFilter;
  /** The chosen status, for the address (`?status=`). */
  onStatusChange?(status: MyListingsFilter): void;
}) {
  const t = useTranslations('myListings');
  const tProfile = useTranslations('profile');
  const errorText = useErrorText();
  const client = useApiClient();
  const queryClient = useQueryClient();
  const query = useMyListings('ALL');
  const [status, setStatus] = useState<MyListingsFilter>(initialStatus);
  const deleted = useMyListings(status === 'ARCHIVED' ? 'ARCHIVED' : null);
  // As many squares as the public grid opens with (the "lend" square counts as one), then "Show more".
  const [pages, setPages] = useState(1);
  const list = useRef<HTMLUListElement>(null);
  const firstNew = useRef<number | null>(null);
  useEffect(() => {
    if (firstNew.current === null) return;
    list.current?.children[firstNew.current]?.querySelector('a')?.focus({ preventScroll: true });
    firstNew.current = null;
  }, [pages]);

  async function perform(id: string, action: ListingAction) {
    const path = { params: { path: { id } } };
    if (action === 'delete') await unwrap(client.DELETE('/api/v1/listings/{id}', path));
    else if (action === 'hide') await unwrap(client.POST('/api/v1/listings/{id}/hide', path));
    else await unwrap(client.POST('/api/v1/listings/{id}/unhide', path));
    await queryClient.invalidateQueries({ queryKey: ['listings'] });
  }

  function choose(next: MyListingsFilter) {
    setStatus(next);
    setPages(1);
    onStatusChange?.(next);
  }

  const items = [...(query.data ?? [])].sort((a, b) => rank(a) - rank(b));
  const counts = ORDER.map((st) => [st, items.filter((l) => l.status === st).length] as const).filter(
    ([, n]) => n > 0,
  );
  // A status asked for by the address that you no longer have shows everything instead of an empty grid.
  const shownStatus =
    status === 'ALL' || status === 'ARCHIVED' || counts.some(([st]) => st === status) ? status : 'ALL';
  const shown =
    shownStatus === 'ARCHIVED'
      ? (deleted.data ?? [])
      : shownStatus === 'ALL'
        ? items
        : items.filter((l) => l.status === shownStatus);
  const adds = shownStatus === 'ALL' ? 1 : 0;
  const limit = pages * ITEMS_STEP - adds;
  const visible = shown.slice(0, limit);

  function showMore() {
    firstNew.current = visible.length + adds;
    setPages((n) => n + 1);
  }

  if (query.isPending)
    return (
      <ul
        aria-busy="true"
        className="m-0 flex w-full list-none flex-wrap justify-start gap-x-3 gap-y-5 p-0 sm:gap-x-4"
      >
        {[0, 1, 2, 3].map((key) => (
          <li key={key} aria-hidden="true" className={CARD_CELL}>
            <div className="bg-ink/10 rounded-media aspect-square animate-pulse" />
            <div className="bg-ink/10 rounded-pill mt-2 h-4 w-2/3 animate-pulse" />
          </li>
        ))}
      </ul>
    );

  if (query.isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-3 py-8">
        <p className="m-0 font-bold">{t('loadFailed')}</p>
        <p className="text-ink/70 m-0">{errorText(query.error)}</p>
        <Button variant="ghost" onClick={() => void query.refetch()}>
          {t('retry')}
        </Button>
      </div>
    );

  if (items.length === 0 && shownStatus !== 'ARCHIVED')
    return (
      <div className="flex flex-col items-start gap-4">
        <EmptyState
          headingLevel={2}
          title={t('emptyTitle')}
          body={t('emptyBody')}
          action={<Button href="/listings/new">{t('lend')}</Button>}
        />
        <DeletedLink onOpen={() => choose('ARCHIVED')} />
      </div>
    );

  const choices: { value: MyListingsFilter; label: React.ReactNode }[] = [
    { value: 'ALL', label: <Labelled text={t('filter.ALL')} count={items.length} /> },
    ...counts.map(([st, n]) => ({ value: st, label: <Labelled text={t(`filter.${st}`)} count={n} /> })),
    { value: 'ARCHIVED', label: t('filter.ARCHIVED') },
  ];

  return (
    <div className="flex flex-col items-start gap-6 sm:gap-8" data-own-items="">
      {/* One row that scrolls sideways on a phone (no wall of pills over the grid), wrapping from sm; on the
          profile's one left edge. */}
      <div
        className="flex w-full [scrollbar-width:none] justify-start overflow-x-auto py-1 sm:overflow-visible [&_fieldset>div]:flex-nowrap [&_fieldset>div]:sm:flex-wrap [&_label]:shrink-0 [&::-webkit-scrollbar]:hidden"
        data-status-filter=""
      >
        <ChoicePills
          legend={t('filterLabel')}
          hideLegend
          choices={choices}
          value={shownStatus}
          onChange={choose}
        />
      </div>
      <p className="sr-only" role="status">
        {t('count', { count: shown.length })}
      </p>
      {shownStatus === 'ARCHIVED' && deleted.isPending ? (
        <p className="text-ink/70 m-0 py-6 text-sm">{t('deleted.loading')}</p>
      ) : shown.length === 0 ? (
        <p className="text-ink/70 m-0 py-6">{t('deleted.none')}</p>
      ) : (
        <ul
          ref={list}
          className="m-0 flex w-full list-none flex-wrap justify-start gap-x-3 gap-y-6 p-0 text-left sm:gap-x-4 sm:gap-y-8"
        >
          {shownStatus === 'ALL' && (
            <li className={CARD_CELL}>
              <AddTile label={t('lend')} />
            </li>
          )}
          {visible.map((listing, index) => (
            <li key={listing.id} className={CARD_CELL}>
              <OwnItemTile
                listing={listing}
                eager={index < 4}
                perform={(action) => perform(listing.id, action)}
              />
            </li>
          ))}
        </ul>
      )}
      {shown.length > visible.length && (
        <div className="flex flex-col items-start gap-2.5">
          <Button variant="ghost" onClick={showMore}>
            {tProfile('showMore')}
          </Button>
          <p className="text-ink/70 m-0 text-sm tabular-nums">
            {tProfile('shownOf', { shown: visible.length, count: shown.length })}
          </p>
        </div>
      )}
    </div>
  );
}

function Labelled({ text, count }: { text: string; count: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {text}
      <span className="tabular-nums opacity-70">{count}</span>
    </span>
  );
}

/** The grid's first square: a new item starts here (it stands where the next item will be). */
function AddTile({ label }: { label: string }) {
  return (
    <Link
      href="/listings/new"
      data-add-item=""
      className="group/add border-ink/30 text-ink hover:border-ink focus-visible:outline-ink rounded-media ease-yoyo flex aspect-square flex-col items-center justify-center gap-3 border border-dashed p-3 text-center text-sm font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-3 sm:text-base"
    >
      <span
        aria-hidden="true"
        className="bg-ink text-canvas ease-yoyo grid size-11 place-items-center rounded-full transition-transform duration-200 group-hover/add:scale-105 sm:size-12"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5 fill-none stroke-current [stroke-width:2.25] [stroke-linecap:round]"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </span>
      {label}
    </Link>
  );
}

/** Without any items, deleted ones are still one quiet press away. */
function DeletedLink({ onOpen }: { onOpen(): void }) {
  const t = useTranslations('myListings');
  return (
    <button
      type="button"
      onClick={onOpen}
      className="text-ink/70 hover:text-ink inline-flex min-h-11 items-center text-sm font-bold underline decoration-1 underline-offset-4 sm:min-h-0"
    >
      {t('deleted.show')}
    </button>
  );
}
