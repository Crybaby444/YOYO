'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { HOME_COLS, HomeSlide } from '@/components/home-slides/HomeSlide';
import { useReducedMotion } from '@/components/motion/hooks';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { Stepper } from '@/components/ui/Stepper';
import { money } from '@/lib/deals/money';
import { PRICE, START, estimate } from '@/lib/lend/estimate';
import { LIST_ITEM_HREF } from '@/lib/site';
import { LendDays } from './LendDays';

/** How long the figure runs to its new value, and how long the calculator waits before it reads the result out. */
const RUN_MS = 400;
const SAY_MS = 500;

/** The lending part of How it works (`section#lend`). */
const LEND_GUIDE_HREF = '/how-it-works#lend';

/** A number that runs to its new value instead of jumping (an odometer feel); at once with reduced motion. */
function useRunning(value: number): number {
  const still = useReducedMotion() || typeof requestAnimationFrame !== 'function';
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (still) {
      from.current = value;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / RUN_MS);
      const v = a + (value - a) * (1 - Math.pow(1 - k, 4));
      setShown(v);
      from.current = v;
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, still]);
  return still ? value : shown;
}

/**
 * The sentence a screen reader hears: the result as it stands on load (a live region does not read what it
 * starts with), then once after each change, when the visitor has stopped changing things for a moment.
 */
function useSettled(sentence: string): string {
  const [said, setSaid] = useState(sentence);
  useEffect(() => {
    const timer = setTimeout(() => setSaid(sentence), SAY_MS);
    return () => clearTimeout(timer);
  }, [sentence]);
  return said;
}

/**
 * Your things can earn (owner, 2026-12-11). One card drawn by a hairline on the page's
 * ground: the visitor sets a price a day (it starts at €30) and taps, on a month's calendar, the days the thing
 * would be out (owner, 2026-12-15; two weekends are chosen on arrival; no row of example things); the
 * month's rent is the one big figure,
 * with the year at this pace under it and the way to lend right below. The result stands on the same ground as
 * everything else, in light and in dark, set off from the choices by a hairline; the only filled thing is the
 * "Lend an item" button, the accent (owner, 2026-12-14/15: one ground per theme, no result block). On a laptop the choices are the left half and the result the right; on a phone the result comes
 * first, so the number stays in view while choosing. Under the button, the quiet way to How it works' lending part.
 */
export function LendCalculator() {
  const t = useTranslations('market.lend');
  const locale = useLocale();
  const [price, setPrice] = useState<number>(START.price);
  const [days, setDays] = useState<readonly number[]>(START.days);
  const result = estimate(price, days.length);
  const month = useRunning(result.month);
  const year = useRunning(result.year);
  const euros = (v: number) => money(Math.round(v) * 100, locale).replace(/[.,]00(?=\D*$)/, '');
  const said = useSettled(t('status', { month: euros(result.month), year: euros(result.year) }));
  // The figure is set from the width of its panel and the length of the final amount, so €7,000 fits a phone.
  const figureLength = [...euros(result.month)].length;
  const sign = euros(PRICE.min).replace(/[\d\s.,  ]/g, '');
  const signFirst = euros(PRICE.min).trim().startsWith(sign);

  return (
    <HomeSlide id="earn" ruled labelledBy="home-lend">
      <h2 id="home-lend" className={`${HOME_COLS.head} type-title m-0 max-w-[18ch] [overflow-wrap:anywhere]`}>
        {t('title')}
      </h2>
      {/* The one lender line (owner: no "you keep the whole rent" note). */}
      <p
        data-lend-lead=""
        className={`${HOME_COLS.aside} text-ink/75 m-0 text-lg leading-relaxed font-medium`}
      >
        {t('lead')}
      </p>
      {/* Below 640px the card runs to the screen's edges, a band between two hairlines, its own above and the next chapter's below (`-mb-8`; `-mx-5` takes back the
          home's 20px phone margin), so the month's seven days are each at least 44px wide even at 320px
          (7 × 44 = 308px). Its text keeps the 20px inset of its own panels; from 640px it is a framed card again. */}
      <div
        data-lend-card=""
        className={`${HOME_COLS.full} border-ink/15 sm:rounded-media -mx-5 -mb-8 grid overflow-hidden border-t text-left sm:mx-0 sm:mb-0 sm:border lg:grid-cols-2 lg:grid-rows-[1fr_auto]`}
      >
        <div
          data-lend-result=""
          aria-hidden="true"
          className="border-ink/15 @container flex min-w-0 flex-col justify-center gap-3 border-b px-5 pt-5 pb-6 sm:items-center sm:px-8 sm:text-center lg:col-start-2 lg:row-start-1 lg:gap-4 lg:border-b-0 lg:border-l lg:px-12 lg:pt-12 lg:pb-6"
        >
          <span className="text-base font-bold">{t('month')}</span>
          <span
            data-lend-month=""
            style={{ fontSize: `min(var(--figure-max), calc(100cqi / ${(figureLength * 0.5).toFixed(2)}))` }}
            className="font-display max-w-full leading-[0.8] font-black whitespace-nowrap tabular-nums [--figure-max:6.5rem] lg:[--figure-max:11rem]"
          >
            {euros(month)}
          </span>
          <span data-lend-year="" className="text-base tabular-nums opacity-90">
            {t('year', { amount: euros(year) })}
          </span>
        </div>

        <div
          data-lend-inputs=""
          className="flex min-w-0 flex-col gap-5 pt-5 pb-2 sm:gap-6 sm:px-8 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:justify-center lg:gap-8 lg:p-10 xl:p-12"
        >
          {/* From 640px as wide as the month under it, edge on edge (owner, 2026-12-17). On a phone the month
              alone runs to the screen's sides, for its 44px days; the price keeps the page's 20px. */}
          <Stepper
            wide
            className="px-5 sm:px-0"
            label={t('price')}
            value={price}
            min={PRICE.min}
            max={PRICE.max}
            step={PRICE.step}
            onChange={setPrice}
            lessLabel={t('less')}
            moreLabel={t('more')}
            {...(signFirst ? { prefix: sign } : { suffix: sign })}
            hint={t('priceRange', { min: euros(PRICE.min), max: euros(PRICE.max) })}
          />
          <LendDays chosen={days} onChange={setDays} />
        </div>

        <div
          data-lend-end=""
          className="lg:border-ink/15 flex flex-row flex-wrap items-center gap-x-4 gap-y-2 px-5 pt-4 pb-6 sm:flex-col sm:gap-3 sm:px-8 sm:text-center lg:col-start-2 lg:row-start-2 lg:border-l lg:px-12 lg:pt-2 lg:pb-12"
        >
          {LIST_ITEM_HREF && (
            <Button href={LIST_ITEM_HREF} size="lg">
              {t('cta')}
            </Button>
          )}
          {/* A visitor reaches the builder through sign-in (RequireSession keeps it as `next`). */}
          <Link
            href={LEND_GUIDE_HREF}
            className="text-ink/75 hover:text-ink decoration-ink/40 hover:decoration-ink inline-flex min-h-11 items-center px-2 text-sm font-bold underline decoration-1 underline-offset-4 transition-colors"
          >
            {t('how')}
          </Link>
        </div>

        <p role="status" data-lend-status="" className="sr-only">
          {said}
        </p>
      </div>
    </HomeSlide>
  );
}
