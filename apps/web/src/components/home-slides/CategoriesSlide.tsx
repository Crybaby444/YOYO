import type { Locale } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { Link } from '@/i18n/navigation';
import { categoryLink, categoryName } from '@/lib/catalog/categories';
import { displayFit } from '@/lib/display-fit';
import type { HomeCategoryTile } from '@/lib/home/categories';
import { HOME_COLS, HomeSlide } from './HomeSlide';

const TILE_NAME = (name: string) =>
  ({ ...displayFit(name, { max: 'var(--text-display-s)' }), '--fit-em': 0.5 }) as CSSProperties;

/**
 * What people rent: eight top categories as photo tiles (`homeCategories`), each leading
 * to its page. The cover is the newest listing's first photo; a category without one shows the card's own quiet
 * "No photo" sheet. Flat: the photo or a hairline frame on the page's ground, the name in display type under it.
 */
export function CategoriesSlide({ tiles, locale }: { tiles: readonly HomeCategoryTile[]; locale: Locale }) {
  const t = useTranslations('market.categories');
  const tc = useTranslations('catalog');
  if (tiles.length === 0) return null;

  return (
    <HomeSlide id="categories" ruled labelledBy="home-categories">
      <h2 id="home-categories" className={`${HOME_COLS.head} type-section m-0 [overflow-wrap:anywhere]`}>
        {t('title')}
      </h2>
      <ul
        className={`${HOME_COLS.full} m-0 grid list-none grid-cols-2 gap-x-4 gap-y-8 p-0 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8`}
      >
        {tiles.map(({ node, count, cover }) => (
          <li key={node.id} className="@container min-w-0">
            <Link href={categoryLink(node, locale)} className="group/tile flex flex-col gap-3">
              <span className="rounded-media border-ink/15 relative block aspect-square overflow-hidden border">
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element -- card-size covers sized by the API's storage
                  <img
                    src={cover}
                    alt=""
                    width={640}
                    height={640}
                    loading="lazy"
                    decoding="async"
                    className="ease-yoyo size-full object-cover transition-transform duration-450 group-hover/tile:scale-[1.04] motion-reduce:transition-none"
                  />
                ) : (
                  <span
                    data-no-photo=""
                    className="text-ink/70 grid size-full place-items-center px-3 text-center text-sm font-bold"
                  >
                    <span className="flex flex-col items-center gap-2">
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className="size-[18px] fill-none stroke-current [stroke-width:1.75] [stroke-linecap:round] [stroke-linejoin:round]"
                      >
                        <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
                        <path d="m3.5 16 5-4.5 4 3.5 2.5-2 5.5 4.5M3 3l18 18" />
                      </svg>
                      {t('noPhoto')}
                    </span>
                  </span>
                )}
              </span>
              <span className="flex flex-col gap-1">
                {/* On a phone the name shrinks a little before its longest word would break. */}
                <span
                  style={TILE_NAME(categoryName(node, locale))}
                  className="type-block max-sm:text-display-fit text-balance [overflow-wrap:anywhere] underline-offset-4 group-hover/tile:underline max-sm:[hyphens:manual]"
                >
                  {categoryName(node, locale)}
                </span>
                {count !== null && (
                  <span className="text-ink/70 text-sm font-semibold tabular-nums">
                    {tc('inCategory', { count })}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSlide>
  );
}
