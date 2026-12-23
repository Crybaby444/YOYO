'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';
import { ReviewList } from './ReviewList';
import { Stars } from './Stars';
import { formatScore } from './format';

type Source = { kind: 'user'; id: string } | { kind: 'listing'; id: string };

/**
 * Public reviews of a person or an item, a page at a time ("More reviews"). An item's are headed by their
 * average; a person's score has its own card in the profile's header, so it is not repeated here. With none,
 * `empty` (or nothing).
 */
export function ReviewsFeed({
  source,
  heading,
  empty = null,
}: {
  source: Source;
  heading?: ReactNode;
  empty?: ReactNode;
}) {
  const t = useTranslations('reviews');
  const tp = useTranslations('profile');
  const locale = useLocale();
  const client = useApiClient();
  const query = useInfiniteQuery({
    queryKey: ['reviews', source.kind, source.id],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      source.kind === 'user'
        ? unwrap(
            client.GET('/api/v1/users/{id}/reviews', {
              params: { path: { id: source.id }, query: { page: pageParam } },
            }),
          )
        : unwrap(
            client.GET('/api/v1/catalog/listings/{id}/reviews', {
              params: { path: { id: source.id }, query: { page: pageParam } },
            }),
          ),
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });

  const ofPerson = source.kind === 'user';
  // Under an item the reviews are extra: if they fail, the page goes on without them.
  if (query.isError && !query.data)
    return ofPerson ? (
      <div className="flex flex-col items-start gap-3 py-6">
        <p className="m-0 text-sm">{t('loadFailed')}</p>
        <Button variant="ghost" onClick={() => void query.refetch()} loading={query.isRefetching}>
          {tp('retry')}
        </Button>
      </div>
    ) : null;
  if (!query.data) return ofPerson ? <Waiting /> : null;
  const first = query.data.pages[0]!;
  if (first.total === 0) return <>{empty}</>;
  const reviews = query.data.pages.flatMap((page) => page.items);
  return (
    <div
      className={`flex flex-col gap-4 ${ofPerson && first.total === 1 ? 'w-full max-w-[46rem]' : ''}`}
      data-reviews-feed={source.kind}
    >
      {!ofPerson && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          {heading}
          <p className="m-0 flex items-center gap-3">
            {first.average > 0 && (
              <>
                <span
                  className="font-display text-4xl leading-none font-black tabular-nums"
                  aria-hidden="true"
                >
                  {formatScore(first.average, locale, true)}
                </span>
                <Stars value={first.average} size={16} />
              </>
            )}
            <span className="text-ink/75 text-sm">{t('count', { count: first.total })}</span>
          </p>
        </div>
      )}
      <ReviewList reviews={reviews} showItem={!ofPerson} />
      {query.hasNextPage && (
        <Button
          variant="ghost"
          onClick={() => void query.fetchNextPage()}
          loading={query.isFetchingNextPage}
          className={ofPerson ? 'self-center' : 'self-start'}
        >
          {t('more')}
        </Button>
      )}
    </div>
  );
}

/** Two reviews' places while they load, drawn still. */
function Waiting() {
  return (
    <div aria-busy="true" className="grid gap-x-12 lg:grid-cols-2">
      {[0, 1].map((row) => (
        <div
          key={row}
          className={`border-ink/15 flex flex-col gap-3 border-t py-6 ${row ? 'max-lg:hidden' : ''}`}
        >
          <div className="flex items-center gap-3">
            <span className="bg-ink/10 size-11 rounded-full" />
            <span className="bg-ink/10 h-4 w-40 rounded-full" />
          </div>
          <span className="bg-ink/10 h-4 w-28 rounded-full" />
          <span className="bg-ink/10 h-4 w-4/5 rounded-full" />
        </div>
      ))}
    </div>
  );
}
