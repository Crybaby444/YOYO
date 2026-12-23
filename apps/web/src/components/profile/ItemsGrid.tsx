'use client';

import type { CatalogItem } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { CARD_CELL } from '@/components/catalog/CardRow';
import { HeartButton } from '@/components/catalog/HeartButton';
import { sharedPhotoStyle } from '@/components/catalog/ListingCard';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { Button } from '@/components/ui/Button';
import { formatEuros } from '@/lib/listings/money';
import { listingPath } from '@/lib/seo';

/** How many items a person's grid opens with, and how many "Show more" adds (it fills rows of 2 and of 4). */
export const ITEMS_STEP = 24;

/**
 * How far each person's grid was opened on this visit: coming Back from an item finds the same place in the
 * list. Written only by a press, so never on the server.
 */
const openedTo = new Map<string, number>();

/**
 * A person's items as a grid of square photos (owner, 2026-12-11), two to a line on a phone
 * and four on a laptop, a short last line on the centre axis. `total` is how many the person has: the API sends
 * the newest 48, and where there are more the end of the grid says so.
 */
export function ItemsGrid({
  items,
  total,
  userId,
  name,
}: {
  items: CatalogItem[];
  total: number;
  userId: string;
  name: string;
}) {
  const t = useTranslations('profile');
  const [shown, setShown] = useState(() => openedTo.get(userId) ?? ITEMS_STEP);
  const list = useRef<HTMLUListElement>(null);
  // The first of the items just added takes the focus: the button may be gone, and the list goes on from there.
  const firstNew = useRef<number | null>(null);
  useEffect(() => {
    if (firstNew.current === null) return;
    list.current?.children[firstNew.current]?.querySelector('a')?.focus({ preventScroll: true });
    firstNew.current = null;
  }, [shown]);

  if (items.length === 0)
    return <p className="text-ink/70 m-0 py-8 [overflow-wrap:anywhere]">{t('noItems', { name })}</p>;

  const visible = items.slice(0, shown);
  const more = items.length > visible.length;
  const all = Math.max(total, items.length);

  function showMore() {
    const next = shown + ITEMS_STEP;
    firstNew.current = shown;
    openedTo.set(userId, next);
    setShown(next);
  }

  return (
    <div className="flex flex-col items-start gap-8 sm:gap-10">
      <ul
        ref={list}
        data-items-grid=""
        className="m-0 flex w-full list-none flex-wrap justify-start gap-x-3 gap-y-5 p-0 text-left sm:gap-x-4 sm:gap-y-7"
      >
        {visible.map((item, index) => (
          <li key={item.id} className={CARD_CELL}>
            <ItemTile item={item} eager={index < 4} />
          </li>
        ))}
      </ul>
      {more ? (
        <div className="flex flex-col items-start gap-2.5">
          <Button variant="ghost" onClick={showMore}>
            {t('showMore')}
          </Button>
          <p className="text-ink/70 m-0 text-sm tabular-nums">
            {t('shownOf', { shown: visible.length, count: all })}
          </p>
        </div>
      ) : (
        all > items.length && (
          <p className="text-ink/70 m-0 text-sm" data-items-rest="">
            {t('newestOf', { shown: items.length, count: all })}
          </p>
        )
      )}
    </div>
  );
}

/** One item of the grid: a square photo with the price a day on it, and its title on one line under it. */
function ItemTile({ item, eager }: { item: CatalogItem; eager: boolean }) {
  const t = useTranslations('catalog.card');
  const locale = useLocale();
  const photo = useRef<HTMLImageElement>(null);
  return (
    <article className="group/card relative flex flex-col gap-2">
      <div className="border-ink/15 bg-mist rounded-media relative aspect-square overflow-hidden border">
        {item.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- sized by the API's storage, 640×480
          <img
            ref={photo}
            style={sharedPhotoStyle(item.id)}
            src={item.cover.card}
            alt=""
            width={640}
            height={480}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            className="ease-yoyo size-full object-cover transition-transform duration-450 group-hover/card:scale-[1.04]"
          />
        ) : (
          <div className="text-ink/70 grid size-full place-items-center p-3 text-center text-sm font-bold">
            {t('noPhoto')}
          </div>
        )}
        {item.demo && (
          <span
            className="rounded-pill border-ink/20 bg-surface text-ink type-caption absolute top-2 left-2 inline-flex items-center border px-2 py-0.5 sm:top-3 sm:left-3 sm:px-2.5 sm:py-1"
            data-demo=""
          >
            {t('demo')}
          </span>
        )}
        <p
          className="bg-surface text-ink border-ink/15 rounded-pill absolute bottom-2 left-2 m-0 max-w-[calc(100%-1rem)] truncate border px-2.5 py-1 text-sm leading-snug font-bold tabular-nums max-[359px]:px-2 max-[359px]:text-xs sm:bottom-3 sm:left-3 sm:max-w-[calc(100%-1.5rem)] sm:px-3"
          data-price=""
        >
          {t('perDay', { price: formatEuros(item.dailyCents, locale) })}
        </p>
      </div>
      <h2
        className="m-0 truncate px-0.5 text-sm leading-snug font-semibold sm:text-base"
        lang={item.contentLocale}
      >
        <TransitionLink
          href={listingPath(item.id, item.title)}
          title={item.title}
          // Only the photo of the item that was opened flies to its page.
          onClick={() => photo.current?.setAttribute('data-shared-photo', '')}
          className="after:rounded-media focus-visible:after:outline-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-3"
        >
          {item.title}
        </TransitionLink>
      </h2>
      <HeartButton
        listingId={item.id}
        title={item.title}
        className="absolute top-2 right-2 z-10 max-sm:size-9! sm:top-3 sm:right-3"
      />
    </article>
  );
}
