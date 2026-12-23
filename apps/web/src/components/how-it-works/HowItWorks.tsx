import { useTranslations } from 'next-intl';
import { FaqList } from '@/components/pages/FaqList';
import { PageBanner } from '@/components/pages/PageBanner';
import { Steps } from '@/components/pages/Steps';
import { TrustRows } from '@/components/trust/TrustRows';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { dealSteps, STEP_HOURS, type DealSide } from '@/lib/deal-steps';
import { faqGroups, HOW_IT_WORKS_FAQ } from '@/lib/faq';
import { feeValues, type PublicFees } from '@/lib/fees';
import { LIST_ITEM_HREF } from '@/lib/site';
import { SideSwitch } from './SideSwitch';

const CLAIM = ['check', 'fine', 'agreed', 'disputed'] as const;

/** The head of a part (Renting, Lending): its heading at the section step and one line, on the centre axis. */
function PartHead({ id, heading, lead }: { id: string; heading: string; lead: string }) {
  return (
    <div className="flex flex-col items-center gap-4 text-center max-sm:items-start max-sm:gap-3 max-sm:text-left">
      <h2 id={id} className="type-section text-balance">
        {heading}
      </h2>
      <p className="text-ink/75 max-w-lead text-lg leading-relaxed text-balance">{lead}</p>
    </div>
  );
}

/**
 * How it works (the one complete place for the flow): a title and one line, a
 * Renting | Lending switch, the renter's part (the four steps the home tells, from the same `market.steps` keys,
 * each with two facts; then the deposit, which the FAQ links to as `#deposit`), the lender's (the four steps, the
 * money from the fee settings, Lend an item), what every deal has (the promises, for both sides), and the owners'
 * questions with the way to all of them. Not here on purpose: "What protects you" (it repeated the promises), the
 * renter's three FAQ groups (they repeated the steps and the deposit) and the closing search block (the header
 * has the way to the catalog). Flat: type and hairlines on the page's ground.
 */
export function HowItWorks({ fees }: { fees: PublicFees }) {
  const t = useTranslations('howItWorksPage');
  const tMarket = useTranslations('market');
  const tFaq = useTranslations('faq');
  const money = feeValues(fees);
  const groups = faqGroups(tFaq, HOW_IT_WORKS_FAQ, fees);
  const steps = (side: DealSide) =>
    dealSteps(tMarket, side).map((step) => ({
      ...step,
      facts: [t(`${side}.facts.${step.id}.a`, STEP_HOURS), t(`${side}.facts.${step.id}.b`, STEP_HOURS)],
    }));

  return (
    <main className="flex flex-1 flex-col">
      <PageBanner title={t('title')} lead={t('lead')} />

      <div className="relative">
        <SideSwitch label={t('switchLabel')} names={{ rent: t('rent.tab'), lend: t('lend.tab') }} />

        <section
          id="rent"
          aria-labelledby="rent-heading"
          className="page flex scroll-mt-36 flex-col gap-10 pt-4 pb-8 sm:gap-20 sm:pt-14 sm:pb-28"
        >
          <PartHead id="rent-heading" heading={t('rent.heading')} lead={t('rent.lead')} />
          <Steps label={t('rent.stepsLabel')} items={steps('rent')} />

          <div id="deposit" className="flex scroll-mt-36 flex-col gap-6 sm:gap-8">
            <h3 className="type-block text-center max-sm:text-left">{t('deposit.heading')}</h3>
            <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
              <div className="border-ink flex flex-col gap-3 border-t pt-5">
                <h4 className="text-xl leading-snug font-bold">{t('deposit.covers.title')}</h4>
                <p className="text-ink/80 text-base leading-relaxed">{t('deposit.covers.body')}</p>
                <p className="text-base leading-relaxed font-semibold">{t('deposit.covers.note')}</p>
              </div>
              <div className="border-ink flex flex-col gap-3 border-t pt-5">
                <h4 className="text-xl leading-snug font-bold">{t('deposit.claim.title')}</h4>
                <ol className="divide-ink/15 flex flex-col divide-y">
                  {CLAIM.map((key, at) => (
                    <li key={key} className="flex gap-4 py-3 first:pt-1">
                      <span
                        aria-hidden="true"
                        className="font-display w-5 shrink-0 text-2xl leading-none font-black tabular-nums"
                      >
                        {at + 1}
                      </span>
                      <span className="text-ink/80 text-base leading-relaxed">
                        {t(`deposit.claim.${key}`, STEP_HOURS)}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        <section id="lend" aria-labelledby="lend-heading" className="border-ink/15 scroll-mt-36 border-t">
          <div className="page flex flex-col gap-10 pt-8 pb-8 sm:gap-20 sm:pt-20 sm:pb-28">
            <PartHead id="lend-heading" heading={t('lend.heading')} lead={t('lend.lead')} />
            <Steps label={t('lend.stepsLabel')} items={steps('lend')} />

            {/* The money: the fee and the first free days from the settings, never typed. */}
            <div
              data-fee=""
              className="flex flex-col items-center gap-4 text-center max-sm:items-start max-sm:gap-3 max-sm:text-left"
            >
              <p className="font-display text-display-m leading-[0.85] font-black uppercase sm:text-[clamp(3rem,9vw,6.5rem)]">
                {t('lend.fee.title')}
              </p>
              <p className="max-w-[34ch] text-xl leading-snug font-bold text-balance sm:text-2xl">
                {t('lend.fee.keep')}
              </p>
              <p className="text-ink/75 max-w-lead text-base leading-relaxed">
                {t('lend.fee.percent', money)}
                {fees.welcomeDays > 0 && (
                  <>
                    {' '}
                    <span data-fee-welcome="">{t('lend.fee.welcome', money)}</span>
                  </>
                )}
              </p>
            </div>

            {LIST_ITEM_HREF && (
              <div className="flex justify-center max-sm:-mt-4 max-sm:justify-start">
                <Button href={LIST_ITEM_HREF} size="lg">
                  {t('lend.cta')}
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>

      <section id="promise" aria-labelledby="promise-heading" className="border-ink/15 border-t">
        <div className="page flex flex-col gap-6 pt-8 pb-8 sm:gap-10 sm:pt-20 sm:pb-28">
          <h2 id="promise-heading" className="type-section text-center text-balance max-sm:text-left">
            {t('promise.heading')}
          </h2>
          <TrustRows variant="rows" big />
        </div>
      </section>

      <section aria-labelledby="hiw-faq" className="border-ink/15 border-t">
        <div className="page flex flex-col gap-6 pt-8 pb-8 sm:gap-10 sm:pt-20 sm:pb-28">
          <h2 id="hiw-faq" className="type-section text-center max-sm:text-left">
            {t('faq.heading')}
          </h2>
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 sm:gap-10">
            <FaqList groups={groups} titled={false} />
            <Link
              href="/faq"
              className="text-ink decoration-ink/40 hover:decoration-ink inline-flex min-h-11 items-center self-start font-bold underline underline-offset-4 sm:min-h-0 sm:self-center"
            >
              {t('faq.all')}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
