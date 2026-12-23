'use client';

import type { QuoteView } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { FeeLine } from '@/components/deals/FeeLine';
import { useMoney } from '@/lib/deals/money';

const ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-3';

/**
 * The price of the picked days as hairline rows: days × price, the weekly discount when it
 * applies, the service fee, the deposit held and the total. Every number is the domain's own `quote`, the
 * one the booking already computes (`priceRange`): nothing is worked out here. Before the days are picked
 * it shows the deposit that will be held and a hint, never a made-up total.
 */
export function PriceBreakdown({
  quote,
  depositCents,
  title,
}: {
  quote: QuoteView | null;
  /** The listing's deposit, shown before the days are picked. */
  depositCents: number;
  /** A heading for the rows (an offer being written: "If the owner agrees"); none by default. */
  title?: string;
}) {
  const t = useTranslations('booking.summary');
  const money = useMoney();
  const deposit = quote ? quote.depositCents : depositCents;

  return (
    // A group, not a landmark: it always stands inside a block with a name of its own (the listing's Price section,
    // the booking box), and two regions called "Price" on one page could not be told apart.
    <div
      role="group"
      aria-label={title ?? t('title')}
      aria-live="polite"
      className="flex flex-col"
      data-price-summary=""
      data-price-breakdown=""
    >
      {title && <h3 className="type-label pb-1">{title}</h3>}
      {quote === null && <p className="border-ink/15 text-ink/70 m-0 border-t py-3 text-sm">{t('empty')}</p>}
      <dl className="divide-ink/15 border-ink/15 m-0 flex flex-col divide-y border-t text-base">
        {quote !== null && (
          <>
            <div className={ROW}>
              <dt>
                {t(quote.priceSource === 'AGREED' ? 'agreed' : 'days', {
                  price: money(quote.dailyCents),
                  days: quote.days,
                })}
              </dt>
              <dd className="tabular-nums">{money(quote.baseCents)}</dd>
            </div>
            {quote.discountCents > 0 && (
              <div className={ROW}>
                <dt>{t('discount', { percent: quote.discountPercent })}</dt>
                <dd className="tabular-nums">{money(-quote.discountCents)}</dd>
              </div>
            )}
            {/* The row itself, right under the list (a wrapper would break the definition list). */}
            <FeeLine quote={quote} className="py-3 [&_dd]:font-normal" />
          </>
        )}
        {deposit > 0 && (
          <div className={ROW}>
            <dt>{t('deposit')}</dt>
            <dd className="tabular-nums">{money(deposit)}</dd>
          </div>
        )}
        {quote !== null && (
          // The ink line above the total is the one strong rule of the block, as on a receipt.
          <div className={`${ROW} border-ink !border-t`}>
            <dt className="font-bold">{t('total')}</dt>
            <dd className="font-bold tabular-nums" data-total="">
              {money(quote.totalCents)}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
