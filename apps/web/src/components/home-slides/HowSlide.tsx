import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { dealSteps } from '@/lib/deal-steps';
import { HOME_COLS, HomeSlide } from './HomeSlide';

const QUIET_LINK =
  'text-ink/75 hover:text-ink decoration-ink/40 hover:decoration-ink inline-flex min-h-11 items-center text-sm font-bold underline decoration-1 underline-offset-4 transition-colors';

function Column({
  id,
  name,
  steps,
  href,
  more,
}: {
  id: string;
  name: string;
  steps: readonly { title: string; body: string }[];
  href: string;
  more: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <h3 id={id} className="type-block">
        {name}
      </h3>
      <ol aria-labelledby={id} className="border-ink/15 m-0 flex list-none flex-col border-t p-0">
        {steps.map((step, at) => (
          <li key={step.title} className="border-ink/15 grid grid-cols-[2.5rem_1fr] gap-x-3 border-b py-4">
            <span
              aria-hidden="true"
              className="font-display row-span-2 text-4xl leading-none font-black tabular-nums"
            >
              {at + 1}
            </span>
            <p className="m-0 text-base leading-snug font-bold">{step.title}</p>
            <p className="text-ink/75 m-0 text-sm leading-relaxed">{step.body}</p>
          </li>
        ))}
      </ol>
      <div>
        <Link href={href} className={QUIET_LINK}>
          {more}
        </Link>
      </div>
    </div>
  );
}

/**
 * How a deal goes (4 + 4 steps from today's flow), for
 * both sides: two columns, Renting and Lending, four numbered steps each with one line of substance (who does
 * what, by when, when money moves), from `market.steps` through `dealSteps`: the very texts How it works and the
 * listing read. Each column leads to its part of How it works. On a phone the lending column comes under the
 * renting one. Hairlines and type on the one ground.
 */
export function HowSlide() {
  const t = useTranslations('market');
  const tHow = useTranslations('howItWorksPage');

  return (
    <HomeSlide id="how" ruled labelledBy="home-how">
      <div className={HOME_COLS.side}>
        <h2 id="home-how" className="type-section m-0 max-w-[12ch] text-balance [overflow-wrap:anywhere]">
          {t('steps.title')}
        </h2>
      </div>
      <div className={`${HOME_COLS.main} grid gap-10 md:grid-cols-2 md:gap-8`}>
        <Column
          id="home-how-rent"
          name={tHow('rent.tab')}
          steps={dealSteps(t, 'rent')}
          href="/how-it-works#rent"
          more={t('steps.rentLink')}
        />
        <Column
          id="home-how-lend"
          name={tHow('lend.tab')}
          steps={dealSteps(t, 'lend')}
          href="/how-it-works#lend"
          more={t('lend.how')}
        />
      </div>
    </HomeSlide>
  );
}
