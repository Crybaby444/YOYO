'use client';

import type { ShopSummary } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useUserShops } from '@/lib/shops/queries';

/** A shop front, drawn in the site's line icons: an awning over a door. */
export const SHOP_ICON = (
  <>
    <path d="M4 9.5 5.5 4.5h13L20 9.5" />
    <path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
    <path d="M5.5 11.5v8h13v-8M10 19.5v-4.5h4v4.5" />
  </>
);

/**
 * The top of a shop's card: a strip of three squares, the newest of its items (a shop has no cover of its own).
 * What the photos do not fill is one quiet field with the shop's mark, never empty boxes (owner, 2026-11-29).
 */
export function ShopCovers({ covers }: { covers: string[] }) {
  const photos = covers.slice(0, 3);
  const free = 3 - photos.length;
  return (
    <div data-shop-covers={photos.length === 0 ? 'empty' : ''} className="grid grid-cols-3 gap-0.5">
      {photos.map((src) => (
        <span key={src} className="bg-mist block aspect-square overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- small thumbnails from the photo store */}
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            className="ease-yoyo size-full object-cover transition-transform duration-450 group-hover:scale-[1.04]"
          />
        </span>
      ))}
      {free > 0 && (
        <span
          aria-hidden="true"
          className={`bg-mist text-ink/70 grid place-items-center ${
            free === 3 ? 'col-span-3 aspect-[3/1]' : free === 2 ? 'col-span-2' : 'aspect-square'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className="size-8 fill-none stroke-current [stroke-width:1.4] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            {SHOP_ICON}
          </svg>
        </span>
      )}
    </div>
  );
}

/** A shop as a card, one link to its page: the strip of its items, the name, a few words and how many. */
function ShopCard({ shop }: { shop: ShopSummary }) {
  const t = useTranslations('shops');
  return (
    <Link
      href={`/shops/${shop.id}`}
      className="group sheet border-ink/15 hover:border-ink/50 rounded-media flex h-full flex-col overflow-hidden border transition-colors"
      data-shop={shop.id}
    >
      <ShopCovers covers={shop.covers} />
      <span className="flex flex-1 items-center gap-4 p-4 sm:p-5">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-lg leading-snug font-bold [overflow-wrap:anywhere]">
            {shop.name}
          </span>
          {shop.about && <span className="text-ink/75 truncate text-sm">{shop.about}</span>}
          <span className="text-ink/70 text-sm tabular-nums">
            {t('itemCount', { count: shop.itemCount })}
          </span>
        </span>
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="ease-yoyo size-5 shrink-0 fill-none stroke-current [stroke-width:1.8] transition-transform duration-300 [stroke-linecap:round] [stroke-linejoin:round] group-hover:translate-x-0.5"
        >
          <path d="m9 5.5 6.5 6.5L9 18.5" />
        </svg>
      </span>
    </Link>
  );
}

/**
 * A person's shops on their profile, one to three a line, from the profile's left edge. The tab is there only
 * when the person has shops, so there is no empty state here.
 */
export function ShopsGrid({ userId }: { userId: string }) {
  const shops = useUserShops(userId).data ?? [];
  return (
    <ul className="m-0 flex list-none flex-wrap justify-start gap-3 p-0 sm:gap-4">
      {shops.map((s) => (
        <li key={s.id} className="w-full sm:w-[calc((100%-1rem)/2)] xl:w-[calc((100%-2rem)/3)]">
          <ShopCard shop={s} />
        </li>
      ))}
    </ul>
  );
}
