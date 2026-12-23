'use client';

import type { AvailableItem } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { BookingPanel as DealBookingPanel } from '@/components/deals/BookingPanel';
import { MessageOwnerButton } from '@/components/chat/MessageOwnerButton';
import { takesOffers } from '@/components/deals/OfferBox';
import { Button } from '@/components/ui/Button';
import { formatEuros } from '@/lib/listings/money';

/**
 * The item page's booking box: the price a day with the weekly discount (and "Offers welcome"
 * where offers are taken), then the deal screens' booking panel in its `stacked` form (From / Until that open
 * the calendar, the price as rows from the domain's own quote, the request with an Idempotency-Key, the line
 * about when money moves), then "Message the owner". On a phone a bar at the bottom of the screen
 * («€15 / day · Request») leads to it, and opens the calendar, until the box itself is in view.
 */
export function BookingPanel({ item, similarPath }: { item: AvailableItem; similarPath?: string }) {
  const t = useTranslations('item.booking');
  const locale = useLocale();
  const { listing } = item;
  const daily = listing.dailyCents ?? 0;
  const panel = useRef<HTMLElement>(null);
  const panelInView = useInView(panel);
  const perDay = t('perDay', { price: formatEuros(daily, locale) });

  return (
    <>
      <section
        ref={panel}
        id="booking"
        aria-label={t('title')}
        className="sheet border-ink rounded-media flex scroll-mt-24 flex-col gap-5 border-2 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="type-section tabular-nums">{perDay}</p>
          {(listing.weeklyDiscountPercent > 0 || takesOffers(daily)) && (
            <ul className="flex flex-wrap gap-2 text-xs font-bold">
              {listing.weeklyDiscountPercent > 0 && (
                <li className="border-ink rounded-pill border px-2.5 py-1">
                  {t('weekly', { percent: listing.weeklyDiscountPercent })}
                </li>
              )}
              {takesOffers(daily) && (
                <li className="border-ink/25 rounded-pill border px-2.5 py-1">{t('offers')}</li>
              )}
            </ul>
          )}
        </div>
        <DealBookingPanel listingId={listing.id} layout="stacked" similarPath={similarPath} />
        <MessageOwnerButton ownerId={item.owner.id} about={{ id: listing.id, title: listing.title ?? '' }} />
      </section>

      {/* Phones: the way to the box stays at hand while the photos and the description scroll by. In the
          installed app it floats just above the tab bar. */}
      <div
        aria-hidden={panelInView || undefined}
        data-book-bar={panelInView ? 'away' : 'shown'}
        className={`border-ink bg-canvas ease-yoyo rounded-float fixed inset-x-5 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 border py-2 pr-2 pl-5 transition-[translate,opacity] duration-300 motion-reduce:transition-none lg:hidden [@media(display-mode:standalone)]:bottom-[calc(max(10px,env(safe-area-inset-bottom))+80px)] ${
          panelInView ? 'pointer-events-none translate-y-3 opacity-0' : ''
        }`}
      >
        <p className="font-display min-w-0 text-2xl leading-none font-black uppercase tabular-nums">
          {perDay}
        </p>
        <Button
          tabIndex={panelInView ? -1 : undefined}
          onClick={() => {
            const box = panel.current;
            if (!box) return;
            box.scrollIntoView({ block: 'start' });
            const from = box.querySelector<HTMLButtonElement>('[data-open-calendar="from"]');
            if (from?.getAttribute('aria-expanded') === 'false') from.click();
            // The calendar renders on the next frame: then the focus goes to its day.
            requestAnimationFrame(() =>
              (box.querySelector<HTMLButtonElement>('[role="grid"] button[tabindex="0"]') ?? from)?.focus({
                preventScroll: true,
              }),
            );
          }}
        >
          {t('request')}
        </Button>
      </div>
    </>
  );
}

/**
 * Whether the element is on the screen. It starts true on the server and the client alike (so hydration
 * matches and the bar stays away until the observer says otherwise), and stays true when the browser
 * cannot tell.
 */
function useInView(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? false), {
      threshold: 0.15,
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}
