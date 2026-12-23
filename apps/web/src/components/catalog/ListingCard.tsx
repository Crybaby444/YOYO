'use client';

import { cents, quote } from '@yoyo/domain';
import type { CatalogItem } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PHONE_FIT, phoneFit } from '@/lib/display-fit';
import { formatEuros } from '@/lib/listings/money';
import { listingPath } from '@/lib/seo';
import { HeartButton } from './HeartButton';

/** The shared name of an item's photo in the catalog and on its page: the photo flies between them. */
const photoTransitionName = (id: string) => `listing-photo-${id}`;

/**
 * Style and attribute that give a photo its shared name during a page switch (globals.css: only under
 * `html[data-page-switch]`, so the language and theme switches never see it).
 */
export const sharedPhotoStyle = (id: string) =>
  ({ '--shared-photo': photoTransitionName(id) }) as CSSProperties;

/**
 * A catalog card: cover 4:3 (its box is sized before the photo loads) with the
 * heart, "ID checked" when the owner's ID is, and "1/N" when there are several photos; then a quiet meta line
 * `CATEGORY · ★ 4.9 (14)`, the title, the price a day in the display face, and two chips: the deposit (or
 * "No deposit") and the district. The whole card is one link; the heart sits on top, outside it. A cover that
 * cannot be loaded leaves the same quiet "No photo" as an item without one, never the browser's broken image.
 */
export function ListingCard({
  item,
  eager = false,
  unavailable = false,
  days,
  dates,
  category,
  highlighted = false,
  headingLevel = 3,
}: {
  item: CatalogItem;
  /** Its pin is under the pointer on the results' map: the cover's hairline turns full ink. */
  highlighted?: boolean | undefined;
  /** The item's category name, for the meta line (the page that has the categories gives it). */
  category?: string | undefined;
  eager?: boolean;
  unavailable?: boolean;
  /** The days the search asks for: the card then also says what the rent comes to for them. */
  days?: number;
  /** The searched days themselves: the item opens with them picked in its calendar. */
  dates?: { from: string; to: string } | undefined;
  /** The title's level: 2 where the cards come straight under the page's h1 (results, saved), 3 under a section. */
  headingLevel?: 2 | 3 | undefined;
}) {
  const t = useTranslations('catalog.card');
  const Title = headingLevel === 2 ? 'h2' : 'h3';
  const locale = useLocale();
  const place = item.district ?? item.city;
  const rated = item.reviewCount > 0 && item.rating !== null;
  const rating = rated
    ? new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
        item.rating!,
      )
    : null;
  const rent = days ? rentFor(item, days) : null;
  const photo = useRef<HTMLImageElement>(null);
  const cover = item.cover?.card;
  // The address that failed, not a yes/no: another cover of the same item gets its own try.
  const [failed, setFailed] = useState<string | null>(null);
  const showCover = Boolean(cover && cover !== failed);
  const photoRef = useCallback(
    (img: HTMLImageElement | null) => {
      photo.current = img;
      // It may have failed in the server's HTML, before React was there to hear its error event.
      if (img && cover && img.complete && img.naturalWidth === 0) setFailed(cover);
    },
    [cover],
  );

  return (
    <div className={`group/card relative h-full ${unavailable ? 'opacity-70' : ''}`}>
      <article className="flex h-full flex-col gap-3">
        <div
          className={`bg-mist rounded-media @container relative aspect-[4/3] overflow-hidden border transition-colors duration-200 ${highlighted ? 'border-ink' : 'border-ink/15 group-hover/card:border-ink/45'}`}
        >
          {showCover ? (
            // eslint-disable-next-line @next/next/no-img-element -- sized by the API's storage, 640×480
            <img
              ref={photoRef}
              style={sharedPhotoStyle(item.id)}
              src={cover}
              onError={() => setFailed(cover ?? null)}
              alt=""
              width={640}
              height={480}
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              className="ease-yoyo size-full object-cover transition-transform duration-450 group-hover/card:scale-[1.04]"
            />
          ) : (
            // On a narrow card (two to a line on a phone) the words would run under the heart in the corner: there a
            // small picture-less mark stays on the centre, clear of it, and the words are read out only.
            <div
              data-no-photo=""
              className="text-ink/70 @container grid size-full place-items-center text-sm font-bold"
            >
              <span className="flex flex-col items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="size-[18px] fill-none stroke-current [stroke-width:1.75] [stroke-linecap:round] [stroke-linejoin:round] @[14rem]:hidden"
                >
                  <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
                  <path d="m3.5 16 5-4.5 4 3.5 2.5-2 5.5 4.5M3 3l18 18" />
                </svg>
                <span className="sr-only @[14rem]:not-sr-only">{t('noPhoto')}</span>
              </span>
            </div>
          )}
          {(item.demo || item.ownerVerified) && (
            // Tags on the cover's top left, clear of the heart: on the page's ground, flat, as a chip.
            <span className="absolute top-3 right-14 left-3 flex flex-wrap items-start gap-1.5">
              {item.ownerVerified && (
                <span className="rounded-pill bg-canvas text-ink type-caption inline-flex items-center px-2.5 py-1 whitespace-nowrap @max-[16rem]:px-2 @max-[16rem]:text-[10px] @max-[16rem]:tracking-[0.02em] max-sm:@max-[16rem]:px-1.5 max-sm:@max-[16rem]:tracking-normal">
                  {/* On the narrowest cards the words would run under the heart: the mark stays, they are read out. */}
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="hidden size-4 fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round] max-sm:@max-[10rem]:block"
                  >
                    <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
                    <path d="M6.5 9.5h4M6.5 14.5h2.5m4-1.5 2 2 3.5-4" />
                  </svg>
                  <span data-id-checked="" className="max-sm:@max-[10rem]:sr-only">
                    {t('idChecked')}
                  </span>
                </span>
              )}
              {item.demo && (
                <span
                  className="rounded-pill bg-canvas text-ink type-caption inline-flex items-center px-2.5 py-1 whitespace-nowrap @max-[16rem]:px-2 @max-[16rem]:text-[10px] @max-[16rem]:tracking-[0.02em]"
                  data-demo=""
                >
                  {t('demo')}
                </span>
              )}
            </span>
          )}
          {/* The cover's foot: the weekly discount on the left, "1/N" on the right; they wrap, never overlap. On the
              narrowest cards there is room for one line of one of them: the discount, and the count is read out. */}
          {((item.weeklyDiscountPercent > 0 && !unavailable) || (showCover && item.photoCount > 1)) && (
            <span className="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-1.5">
              {item.weeklyDiscountPercent > 0 && !unavailable ? (
                <span className="rounded-pill bg-ink text-canvas px-2.5 py-1 text-xs font-bold max-sm:whitespace-nowrap max-sm:@max-[11rem]:px-1.5 max-sm:@max-[11rem]:text-[11px]">
                  {t('weekly', { percent: item.weeklyDiscountPercent })}
                </span>
              ) : (
                <span />
              )}
              {showCover && item.photoCount > 1 && (
                <span
                  data-photo-count=""
                  role="img"
                  aria-label={t('photos', { count: item.photoCount })}
                  className={`rounded-pill bg-canvas text-ink ms-auto px-2 py-0.5 text-xs font-semibold tabular-nums max-sm:@max-[11rem]:px-1.5 max-sm:@max-[11rem]:text-[11px] ${item.weeklyDiscountPercent > 0 && !unavailable ? 'max-sm:@max-[10rem]:sr-only' : ''}`}
                >
                  1/{item.photoCount}
                </span>
              )}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 max-sm:@container">
          {(category || rated) && (
            <p
              data-card-meta=""
              className="text-ink/70 type-caption m-0 [overflow-wrap:anywhere] tabular-nums"
            >
              {category}
              {category && rated && (
                <span aria-hidden="true" className="max-sm:hidden">
                  {' · '}
                </span>
              )}
              {/* On a phone's narrow card the rating keeps its own line, whole. */}
              {rated && (
                <span className="max-sm:block max-sm:whitespace-nowrap">
                  <span aria-hidden="true">★</span> {rating} ({item.reviewCount})
                </span>
              )}
            </p>
          )}
          <Title
            className={`line-clamp-2 text-base leading-snug font-bold [overflow-wrap:break-word] max-[359px]:[--fit-max:0.875rem]! ${PHONE_FIT}`}
            style={phoneFit(item.title, { min: '0.75rem', max: '1rem', locale, display: false })}
            lang={item.contentLocale}
          >
            <TransitionLink
              href={
                dates
                  ? `${listingPath(item.id, item.title)}?from=${dates.from}&to=${dates.to}`
                  : listingPath(item.id, item.title)
              }
              // Only the photo of the card that was opened flies to the item page.
              onClick={() => photo.current?.setAttribute('data-shared-photo', '')}
              className="after:rounded-media focus-visible:after:outline-ink rounded-[6px] after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-3"
            >
              {item.title}
            </TransitionLink>
          </Title>
          {unavailable ? (
            <p className="text-sm font-bold">{t('unavailable')}</p>
          ) : (
            <>
              <p className="font-display text-2xl leading-[0.9] font-black uppercase tabular-nums sm:text-3xl">
                {t('perDay', { price: formatEuros(item.dailyCents, locale) })}
              </p>
              {rent !== null && (
                <p className="text-base font-bold tabular-nums" data-card-total="">
                  {t('forDays', { amount: formatEuros(rent, locale), days: days! })}
                </p>
              )}
              <p className="m-0 mt-auto flex flex-wrap gap-1.5 pt-2">
                <span
                  data-card-chip=""
                  className="rounded-pill border-ink/20 border px-2.5 py-1 text-xs font-semibold max-[359px]:px-1.5 max-[359px]:text-[11px]"
                >
                  {item.depositCents > 0
                    ? t('deposit', { amount: formatEuros(item.depositCents, locale) })
                    : t('noDeposit')}
                </span>
                {place && (
                  <span
                    data-card-chip=""
                    className="rounded-pill border-ink/20 border px-2.5 py-1 text-xs font-semibold [overflow-wrap:anywhere] max-[359px]:px-1.5 max-[359px]:text-[11px]"
                  >
                    {place}
                  </span>
                )}
              </p>
            </>
          )}
        </div>
      </article>
      <HeartButton listingId={item.id} title={item.title} className="absolute top-3 right-3 z-10" />
    </div>
  );
}

/** The rent for `days` days, the weekly discount included (the fee and the deposit come on top). */
function rentFor(item: CatalogItem, days: number): number | null {
  try {
    return quote({
      pricing: {
        dailyCents: cents(item.dailyCents),
        weeklyDiscountPercent: item.weeklyDiscountPercent,
        depositCents: cents(item.depositCents),
        minDays: 1,
        maxDays: days,
      },
      days,
      servicePercent: 0,
    }).rentCents;
  } catch {
    return null;
  }
}
