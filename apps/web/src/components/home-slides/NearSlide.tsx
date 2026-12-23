import type { CatalogItem } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { displayFit } from '@/lib/display-fit';
import { nearItems, placeOf } from '@/lib/home/near';
import { formatEuros } from '@/lib/listings/money';
import { listingPath } from '@/lib/seo';
import { HOME_COLS, HomeSlide } from './HomeSlide';
import { NearCover } from './NearCover';

/** The link over a whole block (feature or row): the title is the link, its box covers the block. */
const OVERLAY =
  "after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-ink after:rounded-media";

/**
 * Just listed: the first thing after the hero is what you can rent, not a slogan. A short
 * plain label (owner, 2026-12-18: the count heading and the city pills are cut, and no "nearby" promise); the
 * newest thing with a photo stands big, said as a sentence: "Event tent 3 × 6 — €35 a day in Ķengarags, Rīga";
 * the next few follow as quiet rows (photo, title, place, price a day), then the way to everything new.
 * Everything comes from `GET /catalog/listings`; a young catalog simply shows fewer rows, an empty one no block.
 *
 * Shape (12 columns): the label 1–7; the big one 1–7, the rows 8–12. On a phone one column.
 */
export function NearSlide({ items }: { items: readonly CatalogItem[] }) {
  const t = useTranslations('market');
  const tCard = useTranslations('catalog.card');
  const locale = useLocale();
  const { feature, rows } = nearItems(items);
  if (!feature) return null;
  const place = placeOf(feature);
  const price = formatEuros(feature.dailyCents, locale);

  return (
    <HomeSlide id="near" ruled labelledBy="home-near">
      <h2
        id="home-near"
        className={`${HOME_COLS.head} type-section m-0 text-balance [overflow-wrap:anywhere]`}
      >
        {t('near.title')}
      </h2>
      {/* The newest thing, big: its photo and what it is, as a sentence. */}
      <article
        data-near-feature=""
        className={`group/near @container relative col-span-full flex min-w-0 flex-col gap-4 ${rows.length > 0 ? 'lg:col-span-7' : 'lg:col-span-8'}`}
      >
        <span className="rounded-media border-ink/15 block aspect-[4/3] overflow-hidden border lg:aspect-[3/2]">
          <NearCover src={feature.cover?.card} size="feature" noPhoto={tCard('noPhoto')} />
        </span>
        <h3
          lang={feature.contentLocale}
          style={{ ...displayFit(feature.title, { max: '2.25rem' }), '--fit-em': 0.52 } as CSSProperties}
          className="font-display max-sm:text-display-fit m-0 text-[clamp(2.25rem,4.4vw,4rem)] leading-[0.9] font-black text-balance [overflow-wrap:anywhere] uppercase max-sm:[hyphens:manual]"
        >
          <Link href={listingPath(feature.id, feature.title)} className={OVERLAY}>
            {feature.title}
          </Link>
        </h3>
        <p className="m-0 text-lg leading-snug font-semibold tabular-nums sm:text-xl">
          {place ? t('near.where', { price, place }) : t('near.price', { price })}
        </p>
      </article>

      {rows.length > 0 && (
        <div className="col-span-full flex min-w-0 flex-col gap-6 lg:col-span-5 lg:col-start-8">
          <ul className="border-ink/15 m-0 flex list-none flex-col border-t p-0">
            {rows.map((item) => {
              const where = placeOf(item);
              return (
                <li
                  key={item.id}
                  data-near-row=""
                  className="group/near border-ink/15 relative grid grid-cols-[4.5rem_1fr_auto] items-center gap-x-4 border-b py-3 max-sm:gap-y-1"
                >
                  <span className="rounded-media border-ink/15 block size-18 overflow-hidden border max-sm:row-span-2">
                    <NearCover src={item.cover?.thumb} size="row" noPhoto={tCard('noPhoto')} />
                  </span>
                  {/* On a phone the title has the line to itself, the place and the price share the next one: a long
                      word stays whole. */}
                  <span className="flex min-w-0 flex-col gap-0.5 max-sm:contents">
                    <span
                      lang={item.contentLocale}
                      className="line-clamp-2 text-base leading-snug font-bold [overflow-wrap:anywhere] max-sm:col-span-2 max-sm:self-end"
                    >
                      <Link
                        href={listingPath(item.id, item.title)}
                        className={`${OVERLAY} underline-offset-4 group-hover/near:underline`}
                      >
                        {item.title}
                      </Link>
                    </span>
                    {where && (
                      <span className="text-ink/70 truncate text-sm font-semibold max-sm:self-start">
                        {where}
                      </span>
                    )}
                  </span>
                  <span className="font-display text-right text-2xl leading-none font-black whitespace-nowrap uppercase tabular-nums max-sm:col-start-3 max-sm:self-start">
                    {tCard('perDay', { price: formatEuros(item.dailyCents, locale) })}
                  </span>
                </li>
              );
            })}
          </ul>
          <div>
            <Button href="/search?sort=new" variant="ghost">
              {t('near.all')}
            </Button>
          </div>
        </div>
      )}
      {rows.length === 0 && (
        <div className="col-span-full lg:col-span-4 lg:col-start-9 lg:self-end">
          <Button href="/search?sort=new" variant="ghost">
            {t('near.all')}
          </Button>
        </div>
      )}
    </HomeSlide>
  );
}
