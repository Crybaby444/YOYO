import { CATEGORY_INDEX_MIN_ITEMS, type Locale } from '@yoyo/shared';
import type { Metadata } from 'next';
import { notFoundMetadata } from '@/lib/not-found-metadata';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CatalogResults } from '@/components/catalog/CatalogResults';
import { currentCountry } from '@/lib/country/server';
import { redirect } from '@/i18n/navigation';
import { categoryLink, categoryName, findBySlug, pathTo } from '@/lib/catalog/categories';
import { catalogSearch, parseCatalogParams } from '@/lib/catalog/params';
import { isAway, loadCategories, loadCategoryFacts, loadPlaces, loadSearch } from '@/lib/catalog/server-api';
import { formatEuros } from '@/lib/listings/money';
import { categorySeo, previewMetadata, seoMetadata } from '@/lib/seo';
import { categoryMetaDescription, categoryMetaTitle, type Translate } from '@/lib/seo-meta';

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function resolve(locale: Locale, slug: string) {
  const tree = await loadCategories();
  // Not knowing the categories is not knowing that this one does not exist: never a 404.
  if (!tree.ok) return tree;
  const found = findBySlug(tree.data, locale, decodeURIComponent(slug));
  return found ? { ok: true as const, ...found, tree: tree.data } : null;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  const found = await resolve(locale, slug);
  if (!found) return notFoundMetadata(locale);
  if (!found.ok) return {};
  const name = categoryName(found.node, locale);
  // The rule counts what the category holds, whatever the filters (W03 §G: ≥ 3 active listings).
  const all = await loadSearch({ page: 1, category: found.node.slug });
  const away = isAway(all);
  // Items that could not be counted do not take the category out of the index.
  const count = all.ok ? all.data.total : away ? CATEGORY_INDEX_MIN_ITEMS : 0;
  const query = parseCatalogParams(await searchParams);
  const [facts, places, country, tc, ti] = await Promise.all([
    away ? undefined : loadCategoryFacts(found.node.slug, query.city),
    query.city && !away ? loadPlaces() : null,
    currentCountry(),
    getTranslations({ locale, namespace: 'catalog' }),
    getTranslations({ locale, namespace: 'categoryIntro' }),
  ]);
  // A root has its own search title and intro (the intro is not drawn on the page, owner 2026-12-10: it is
  // for search engines and link previews only); the city only when the page is filtered to one.
  const root = pathTo(found.tree, found.node.slug).length === 1 ? found.node.slug : null;
  const city = query.city
    ? (facts?.place ??
      (places?.ok ? places.data.cities.find((one) => one.slug === query.city)?.city : undefined))
    : undefined;
  const title = categoryMetaTitle(ti as unknown as Translate, { root, name, city, page: query.page });
  const description = categoryMetaDescription(tc as unknown as Translate, ti as unknown as Translate, {
    root,
    name,
    facts:
      facts && facts.lowestCents !== null
        ? { count: facts.total, price: formatEuros(facts.lowestCents, locale) }
        : null,
    country,
    city,
  });
  const seo = categorySeo({ slug: found.node.slugs[locale], locale, count, params: query });
  return {
    title: `${title} · Yoyo`,
    description,
    ...seoMetadata(seo),
    // A page's own openGraph replaces the site's, so it names its image, address and type itself.
    ...previewMetadata({ locale, canonical: seo.canonical, title, description }),
  };
}

/** A category or subcategory: `/c/{slug}` with the slug of the page's language (W03 §D). */
export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const found = await resolve(locale, slug);
  if (!found) notFound();
  if (!found.ok) throw new Error(`The categories could not be loaded (${found.status})`);
  const query = parseCatalogParams(await searchParams);
  if (!found.exact) redirect({ href: `${categoryLink(found.node, locale)}${catalogSearch(query)}`, locale });
  const t = await getTranslations('catalog');
  const { node, tree } = found;
  const path = pathTo(tree, node.slug);
  const parent = path.length > 1 ? path[path.length - 2]! : null;
  const relatedNodes = node.children.length > 0 ? node.children : (parent?.children ?? []);
  return (
    <CatalogResults
      locale={locale}
      params={query}
      category={node}
      path={categoryLink(node, locale)}
      title={categoryName(node, locale)}
      related={relatedNodes.map((other) => ({
        label: categoryName(other, locale),
        href: categoryLink(other, locale),
        current: other.id === node.id,
      }))}
      crumbs={[
        { label: t('breadcrumbs.home'), href: '/' },
        { label: t('breadcrumbs.catalog'), href: '/c' },
        ...path.map((step) => ({ label: categoryName(step, locale), href: categoryLink(step, locale) })),
      ]}
    />
  );
}
