import type { CatalogQuery, Locale } from '@yoyo/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/catalog/Breadcrumbs';
import { CategoryIndex } from '@/components/catalog/CategoryIndex';
import { coversByRoot } from '@/lib/catalog/categories';
import { loadCategories, loadCategoryOverview, loadSearch } from '@/lib/catalog/server-api';
import { PageHeader } from '@/components/ui/PageHeader';
import { catalogIndexMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'catalog' });
  // The page's heading stays "Catalog" (design); search engines get what people search for.
  return catalogIndexMetadata({ locale, title: t('allMetaTitle'), description: t('allDescription') });
}

/**
 * The catalog (`/c`): the categories, and only them (owner, 2026-11-29: the catalog lives in one place — the
 * header links here, the home no longer lists it). The title carries how many things it holds. What is new
 * and what this browser viewed are the home's.
 */
export default async function CategoriesPage({ params }: Props) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('catalog');
  const [tree, overview] = await Promise.all([loadCategories(), loadCategoryOverview()]);
  // No categories, no catalog: an error page (5xx, so search engines keep what they have), not an empty one.
  if (!tree.ok) throw new Error(`The categories could not be loaded (${tree.status})`);
  const counts = overview?.counts;
  const total = counts ? Object.values(counts).reduce((sum, n) => sum + n, 0) : undefined;
  // Each category's own newest covers; an API one release behind gives none, so the newest page stands in.
  const newest =
    !overview || overview.covers ? null : await loadSearch({ sort: 'new', page: 1 } as CatalogQuery);
  const covers = overview?.covers
    ? Object.fromEntries(
        Object.entries(overview.covers).map(([root, list]) => [root, list.map((cover) => cover.thumb)]),
      )
    : newest?.ok
      ? coversByRoot(tree.data, newest.data.items)
      : undefined;
  return (
    <main className="page page-y stack-page">
      <PageHeader
        title={t('allTitle')}
        count={total}
        crumbs={
          <Breadcrumbs
            items={[{ label: t('breadcrumbs.home'), href: '/' }, { label: t('breadcrumbs.catalog') }]}
            label={t('breadcrumbs.label')}
          />
        }
      />
      <CategoryIndex roots={tree.data} locale={locale} counts={counts} covers={covers} />
    </main>
  );
}
