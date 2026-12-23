import { useLocale, useTranslations } from 'next-intl';
import type { TrustPromiseId } from '@/components/trust/trust';
import { Button } from '@/components/ui/Button';
import { feeValues, type PublicFees } from '@/lib/fees';
import { HOME_COLS, HomeSlide } from './HomeSlide';

/**
 * What the fee pays for, in today's flow, as the promises themselves say it (`trust.promises`, no second copy):
 * nothing is charged before the owner says yes, a contract, the deposit Yoyo holds, help when you can't agree.
 */
export const FEE_BUYS = [
  'payAfterAccept',
  'contract',
  'deposit',
  'disputes',
] as const satisfies readonly TrustPromiseId[];

/**
 * What the fee pays for: the old price sheet, four promise tiles and three protection cards told one
 * thing three times; here it is told once, as the answer to "what does it cost, and what do I get for it?".
 * At the left the fee as the one big figure (the settings' percent, `PUBLIC_FEES`, never typed), who pays it and
 * the lender's "you pay no fee", and the way to How it works; at the right what it buys, as a ledger of sentences
 * (each promise's title and its line between hairlines). With no fee the heading says so and no "0%" is drawn.
 * Nothing about refunds, no-shows or a check window (not live; deal logic frozen).
 */
export function FeeSlide({ fees }: { fees: PublicFees }) {
  const t = useTranslations('market.fee');
  const tFee = useTranslations('howItWorksPage.lend.fee');
  const tTrust = useTranslations('trust.promises');
  const locale = useLocale();
  const values = feeValues(fees);
  const charged = fees.servicePercent > 0;
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(
    fees.servicePercent / 100,
  );

  return (
    <HomeSlide id="fee" ruled labelledBy="home-fee">
      <div className={`${HOME_COLS.side} lg:col-span-5`}>
        <h2 id="home-fee" className="type-section m-0 max-w-[14ch] text-balance [overflow-wrap:anywhere]">
          {charged ? t('title') : t('titleFree')}
        </h2>
        {charged && (
          <p
            data-fee-figure=""
            className="font-display m-0 text-[clamp(5rem,13vw,10rem)] leading-[0.8] font-black tabular-nums"
          >
            {percent}
          </p>
        )}
        <div className="flex max-w-[40ch] flex-col gap-2">
          {charged && <p className="text-ink/75 m-0 text-base leading-relaxed">{t('who', values)}</p>}
          {charged && fees.welcomeDays > 0 && (
            <p className="text-ink/75 m-0 text-base leading-relaxed">{tFee('welcome', values)}</p>
          )}
        </div>
        <Button href="/how-it-works" variant="ghost">
          {t('link')}
        </Button>
      </div>
      <ul className="border-ink/15 col-span-full m-0 flex list-none flex-col self-start border-t p-0 lg:col-span-7 lg:col-start-6">
        {FEE_BUYS.map((id) => (
          <li
            key={id}
            data-fee-buys={id}
            className="border-ink/15 grid gap-x-8 gap-y-1.5 border-b py-5 sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] sm:py-6"
          >
            <h3 className="type-block m-0 text-balance [overflow-wrap:anywhere]">{tTrust(`${id}.title`)}</h3>
            <p className="text-ink/75 m-0 text-base leading-relaxed">{tTrust(`${id}.body`)}</p>
          </li>
        ))}
      </ul>
    </HomeSlide>
  );
}
