import type { QuoteView } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { formatDay, oneStop } from '@/lib/deals/dates';
import { useMoney } from '@/lib/deals/money';

/**
 * The service fee row of a price: "Service fee (10%) · €4.50", or in a new account's first month
 * "Service fee · 0 € · [No fee until 5 Feb 2027]" (owner, 2026-11-26). The percent and the offer come from the quote, frozen into a booking when it is requested.
 */
export function FeeLine({
  quote,
  className = '',
}: {
  quote: Pick<QuoteView, 'servicePercent' | 'serviceFeeCents' | 'servicePromoUntil'>;
  /** Extra classes for the row (its padding in a hairline list). */
  className?: string;
}) {
  const t = useTranslations('booking.summary');
  const locale = useLocale();
  const money = useMoney();
  const promo = quote.servicePromoUntil;
  const date = promo ? formatDay(promo, locale) : '';
  const label = oneStop(t('feePromoLabel', { percent: quote.servicePercent, date }));
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 ${className}`}>
      {/* On a phone the tag may run on under the amount: its date stays whole on one line. */}
      <dt className={`flex flex-col items-start gap-1 ${promo ? 'max-sm:col-[1/3] max-sm:row-start-1' : ''}`}>
        {promo ? t('feeName') : t('fee', { percent: quote.servicePercent })}
        {promo && (
          <span
            data-fee-promo=""
            title={label}
            className="rounded-pill bg-ink text-canvas border-ink/15 inline-flex min-h-6 items-center border px-2.5 py-[3px] text-xs font-bold"
          >
            <span aria-hidden="true">{t('feePromo', { percent: quote.servicePercent, date })}</span>
            <span className="sr-only">{label}</span>
          </span>
        )}
      </dt>
      <dd className="col-start-2 row-start-1 font-bold tabular-nums">{money(quote.serviceFeeCents)}</dd>
    </div>
  );
}
