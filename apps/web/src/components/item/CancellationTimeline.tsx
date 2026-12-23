import { rentRefundPercent, type CancellationPolicy } from '@yoyo/domain';
import { useTranslations } from 'next-intl';

/** A stretch of whole days before the first rental day with one refund: `toDays` null = and earlier. */
export type RefundBand = { fromDays: number; toDays: number | null; percent: 100 | 50 | 0 };

/** Far enough ahead that no policy changes after it (the longest rule today is 14 days). */
const HORIZON = 365;

/**
 * The policy's bands, furthest first, read off the domain's own `rentRefundPercent` (never retyped here):
 * day 1 is the day before the start, the last day a renter may cancel (from the first day the domain says
 * RENTAL_STARTED).
 */
export function cancellationSegments(policy: CancellationPolicy): RefundBand[] {
  const near: RefundBand[] = [];
  for (let days = 1; days <= HORIZON; days++) {
    const percent = rentRefundPercent(policy, days);
    const last = near.at(-1);
    if (last && last.percent === percent) last.toDays = days;
    else near.push({ fromDays: days, toDays: days, percent });
  }
  near.at(-1)!.toDays = null;
  return near.reverse();
}

/**
 * The item's cancellation policy as a timeline: from far before the start to the first day,
 * what a renter who cancels gets back of the rent, then the first day, when the rental can no longer be
 * cancelled. Flat cells between hairlines; the share is said in words, the big figure only repeats it.
 */
export function CancellationTimeline({ policy }: { policy: CancellationPolicy }) {
  const t = useTranslations('cancellation');
  const s = useTranslations('cancellation.segments');
  const bands = cancellationSegments(policy);
  const when = (band: RefundBand) =>
    band.toDays === null
      ? band.fromDays === 1
        ? s('untilStart')
        : s('orMore', { days: band.fromDays })
      : band.fromDays === 1
        ? s('last', { days: band.toDays })
        : s('range', { from: band.fromDays, to: band.toDays });
  const cells = [
    ...bands.map((band) => ({
      key: `${band.fromDays}`,
      figure: `${band.percent}%`,
      when: when(band),
      what: s(`refund.${band.percent}`),
    })),
    { key: 'started', figure: '—', when: s('started'), what: s('startedText') },
  ];
  const title = `${t('title')} · ${t(`names.${policy}`)}`;

  return (
    <div className="flex flex-col gap-4" data-cancellation={policy}>
      <h2 id="cancellation-title" className="type-block">
        {title}
      </h2>
      <ol
        aria-label={title}
        className="border-ink/15 divide-ink/15 rounded-media grid divide-y border sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-y-0"
      >
        {cells.map((cell) => (
          <li key={cell.key} className="flex flex-col gap-1 p-4 sm:p-5">
            <span
              aria-hidden="true"
              className="font-display text-3xl leading-none font-black tabular-nums sm:text-4xl"
            >
              {cell.figure}
            </span>
            <span data-when="" className="mt-2 font-bold">
              {cell.when}
            </span>
            <span data-what="" className="text-ink/75 text-sm">
              {cell.what}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-ink/75 max-w-read m-0 text-sm">{t('note')}</p>
    </div>
  );
}
