import { CATALOG_PAGE_SIZE, type CatalogQuery, type CategoryNode, type Locale } from '@yoyo/shared';
import { currentCountry } from '@/lib/country/server';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { catalogSearch, type CatalogParams, toApiQuery } from '@/lib/catalog/params';
import { daysBetween } from '@/lib/deals/dates';
import { isAway, loadCategories, loadPlaces, loadSearch } from '@/lib/catalog/server-api';
import { allCategories, categoryLink, categoryName, pathTo } from '@/lib/catalog/categories';
import { TrustRows } from '@/components/trust/TrustRows';
import { PageHeader } from '@/components/ui/PageHeader';
import { addDays, todayIn } from '@/lib/listings/calendar';
import { Breadcrumbs, type Crumb } from './Breadcrumbs';
import { CatalogError } from './CatalogError';
import { CatalogFacts } from './CatalogFacts';
import { CatalogShell, ResultsRegion } from './CatalogShell';
import { ChosenInSight } from './ChosenInSight';
import { EmptyResults } from './EmptyResults';
import { CardRow } from './CardRow';
import { FilterBar, type CategoryChoice } from './Filters';
import { Pagination } from './Pagination';
import { ResultsWithMap } from './ResultsWithMap';

/** Rentals start at most this far ahead by default (the deal settings may say less; the API decides). */
const DATES_AHEAD = 365;

/**
 * Dates from an old link that are already past (or too far ahead) are dropped instead of answered with
 * an error: a shared link keeps working, only less narrowed.
 */
function usableParams(params: CatalogParams, today: string): CatalogParams {
  if (params.from && (params.from < today || params.from > addDays(today, DATES_AHEAD))) {
    const rest = { ...params };
    delete rest.from;
    delete rest.to;
    return rest;
  }
  return params;
}

type Props = {
  locale: Locale;
  params: CatalogParams;
  /** The page's category, or none for search. */
  category: CategoryNode | null;
  /** Links next to the title: subcategories of a root, sibling subcategories of a leaf. */
  related: { label: string; href: string; current: boolean }[];
  /** The page's path without the locale and query (`/c/instrumenti`, `/search`). */
  path: string;
  title: string;
  crumbs: Crumb[];
  /** Above the items: the people the words also found (the search page). */
  people?: ReactNode;
  children?: ReactNode;
};

/** Search and category pages: one layout (W03 §B), the results drawn on the server. */
export async function CatalogResults({
  locale,
  params: raw,
  category,
  related,
  path,
  title,
  crumbs,
  people,
}: Props) {
  const t = await getTranslations('catalog');
  const today = todayIn('Europe/Riga');
  const params = usableParams(raw, today);
  const days = params.from && params.to ? daysBetween(params.from, params.to) : undefined;
  const query = toApiQuery(params, category?.slug);
  const [results, places, tree] = await Promise.all([loadSearch(query), loadPlaces(), loadCategories()]);

  // A category page is in search engines: without its items it answers 5xx (c/error.tsx says the same words).
  if (category && isAway(results)) throw new Error('The items of the category could not be loaded');
  if (!results.ok) {
    return (
      <CatalogError
        title={t('error.title')}
        body={t('error.body')}
        action={
          <Link
            href={`${path}${catalogSearch(params)}`}
            className="bg-cta text-cta-fg border-cta rounded-pill inline-flex min-h-11 items-center border px-5 text-sm font-bold tracking-[0.03em] uppercase sm:min-h-10"
          >
            {t('error.retry')}
          </Link>
        }
      />
    );
  }

  const { items, total } = results.data;
  const pages = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
  // Nothing found is not a dead end: the newest items of the catalog come under the empty state.
  const instead = items.length === 0 ? await loadSearch({ sort: 'new', page: 1 } as CatalogQuery) : null;
  // One row of four on a computer, two lines of two on a phone.
  const fresh = instead?.ok ? instead.data.items.slice(0, 4) : [];
  const cities = places.ok ? places.data.cities : [];
  const districts = places.ok ? places.data.districts : [];
  const nodes = tree.ok ? tree.data : [];
  // The Category pill: the roots, and under the page's root its subcategories (one level, so the list stays short).
  const root = category ? pathTo(nodes, category.slug)[0] : undefined;
  const choices: CategoryChoice[] = nodes.flatMap((node) => [
    { key: node.slug, label: categoryName(node, locale), href: categoryLink(node, locale), depth: 0 },
    ...(node.slug === root?.slug
      ? node.children.map((child) => ({
          key: child.slug,
          label: categoryName(child, locale),
          href: categoryLink(child, locale),
          depth: 1,
        }))
      : []),
  ]);
  // The page's category may sit deeper than the list: it is still named on its pill.
  if (category && !choices.some((c) => c.key === category.slug))
    choices.push({
      key: category.slug,
      label: categoryName(category, locale),
      href: categoryLink(category, locale),
      depth: 2,
    });
  // Each card's meta line names its own category.
  const categoryNames = Object.fromEntries(
    allCategories(nodes).map((node) => [node.id, categoryName(node, locale)]),
  );
  const country = await currentCountry();
  const status = t('found', { count: total });

  const pagination = (
    <Pagination
      page={params.page}
      pages={pages}
      hrefFor={(page) => `${path}${catalogSearch(params, { page })}`}
      labels={{
        nav: t('pagination.label'),
        previous: t('pagination.previous'),
        next: t('pagination.next'),
        status: t('pagination.status', { page: params.page, pages }),
      }}
    />
  );
  const head = (
    <>
      {/* No search box here: the one in the header holds the words (owner, 2026-11-28). The count is the
          title's chip; under it one quiet trust line and nothing else (owner, Q7). Under, not beside: next to
          the map the column is too narrow for both, and the line was printed over long titles. */}
      <PageHeader
        align="start"
        title={title}
        count={total > 0 ? total : undefined}
        crumbs={<Breadcrumbs items={crumbs} label={t('breadcrumbs.label')} />}
        meta={
          <div data-trust-line="">
            <TrustRows variant="line" href="/how-it-works" />
          </div>
        }
      >
        {related.length > 0 && (
          <nav aria-label={t('related')}>
            {/* One row that scrolls sideways when it is wider than the page; beside the map it ends with its column. */}
            <ChosenInSight
              className={`-mx-5 flex snap-x scroll-px-5 [scrollbar-width:none] gap-2 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:scroll-px-8 sm:px-8 [&::-webkit-scrollbar]:hidden ${items.length > 0 ? 'lg:mr-0 lg:pr-0' : ''}`}
            >
              {related.map((link) => (
                <li key={link.href} className="shrink-0 snap-start">
                  <Link
                    href={link.href}
                    aria-current={link.current ? 'page' : undefined}
                    className={`rounded-pill ease-yoyo inline-flex min-h-11 items-center border px-4 text-sm font-bold transition-[transform,background-color] duration-250 active:scale-95 sm:min-h-10 ${link.current ? 'bg-accent text-accent-fg border-accent' : 'border-ink/25 hover:border-ink hover:bg-ink/[0.06] bg-transparent'}`}
                  >
                    <span className="whitespace-nowrap">{link.label}</span>
                  </Link>
                </li>
              ))}
            </ChosenInSight>
          </nav>
        )}
      </PageHeader>

      {people}
    </>
  );

  return (
    <CatalogShell>
      <main>
        {/* Under the header, sticky: everything that works on the results. */}
        <FilterBar
          params={params}
          cities={cities}
          districts={districts}
          categories={choices}
          category={category?.slug}
          country={country}
          today={today}
          total={total}
        />
        <div className="page page-y stack-page">
          {params.q && <span hidden data-search-q={params.q} data-search-results={total} />}
          {items.length === 0 ? (
            <>
              {head}
              <ResultsRegion status={status}>
                <div className="flex flex-col gap-10">
                  <EmptyResults
                    params={params}
                    resetHref={params.q ? `${path}?q=${encodeURIComponent(params.q)}` : path}
                  />
                  {fresh.length > 0 && (
                    <section
                      aria-labelledby="catalog-fresh-instead"
                      className="flex flex-col gap-6 sm:items-center"
                      data-fresh-instead=""
                    >
                      <h2 id="catalog-fresh-instead" className="type-section sm:text-center">
                        {t('freshInstead')}
                      </h2>
                      <CardRow items={fresh} categories={categoryNames} />
                    </section>
                  )}
                </div>
              </ResultsRegion>
            </>
          ) : (
            // From lg the list stands beside its map; the title sits in the list's column.
            <ResultsWithMap
              items={items}
              query={{ ...query, country }}
              head={head}
              status={status}
              eager={3}
              days={days}
              categories={categoryNames}
              dates={params.from && params.to ? { from: params.from, to: params.to } : undefined}
              footer={pagination}
            />
          )}
          {/* The category's facts and links: at the foot, under the results, never under the title. */}
          {category && (
            <CatalogFacts
              locale={locale}
              category={category}
              tree={nodes}
              cities={cities}
              city={params.city}
              country={country}
            />
          )}
        </div>
      </main>
    </CatalogShell>
  );
}
