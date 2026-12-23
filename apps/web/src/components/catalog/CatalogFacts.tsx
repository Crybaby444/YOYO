import { countryName, type CategoryNode, type Country, type Locale, type PlacesResponse } from '@yoyo/shared';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { categoryLink, categoryName } from '@/lib/catalog/categories';
import { districtHref, districtName, otherCategories, type CategoryFacts } from '@/lib/catalog/facts';
import { loadCategoryFacts, loadCategoryOverview } from '@/lib/catalog/server-api';
import { formatEuros } from '@/lib/listings/money';

type Cities = PlacesResponse['cities'];

/**
 * Where the facts are about: the page's city by its name (as its items write it; the list of places is
 * kept for minutes and may not know a new town yet), else the visitor's country.
 */
export function factsPlace(
  facts: CategoryFacts,
  cities: Cities,
  city: string | undefined,
  country: Country,
  locale: Locale,
): string {
  if (!city) return countryName(country, locale);
  return facts.place ?? cities.find((one) => one.slug === city)?.city ?? countryName(country, locale);
}

/**
 * The facts in one sentence: the line under the foot's heading and the page's meta description, so
 * what search engines read is what the page shows.
 */
export async function factsSentence(
  locale: Locale,
  category: string,
  place: string,
  facts: CategoryFacts,
): Promise<string> {
  const t = await getTranslations({ locale, namespace: 'catalog.facts' });
  const parts = [
    facts.lowestCents === null
      ? null
      : t('sentence', {
          category,
          place,
          count: facts.total,
          price: formatEuros(facts.lowestCents, locale),
        }),
    facts.withoutDeposit ? t('sentenceNoDeposit', { count: facts.withoutDeposit }) : null,
  ];
  return parts.filter(Boolean).join(' ');
}

type Props = {
  locale: Locale;
  category: CategoryNode;
  tree: CategoryNode[];
  cities: Cities;
  /** The city's slug from the address, if any. */
  city?: string;
  country: Country;
};

// On a phone every link is a line of its own, 44px high; a place written as one long word breaks in its column.
const linkClass =
  'decoration-ink/30 hover:decoration-ink underline underline-offset-4 transition-[text-decoration-color] duration-250 max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:max-w-full max-sm:items-center max-sm:[overflow-wrap:anywhere]';
const listClass = 'grid grid-cols-2 gap-x-6 gap-y-2.5 max-sm:gap-y-0 sm:grid-cols-3';

/**
 * The foot of a category page (owner): the category in numbers and plain
 * links to its districts and to the other categories, drawn on the server so they can be followed. Only
 * here, under the results, never under the title; nothing when the category holds no items.
 */
export async function CatalogFacts({ locale, category, tree, cities, city, country }: Props) {
  const [facts, overview] = await Promise.all([
    loadCategoryFacts(category.slug, city),
    loadCategoryOverview(),
  ]);
  if (!facts) return null;
  const t = await getTranslations({ locale, namespace: 'catalog.facts' });
  const name = categoryName(category, locale);
  const place = factsPlace(facts, cities, city, country, locale);
  const sentence = await factsSentence(locale, name, place, facts);
  const path = categoryLink(category, locale);
  const others = otherCategories(tree, category.slug, overview?.counts ?? {}, locale, city);

  const rows: { key: string; label: string; value: string }[] = [
    { key: 'items', label: t('items'), value: t('itemsValue', { count: facts.total }) },
  ];
  if (facts.lowestCents !== null)
    rows.push({ key: 'lowest', label: t('lowest'), value: formatEuros(facts.lowestCents, locale) });
  if (facts.withoutDeposit !== null)
    rows.push({
      key: 'noDeposit',
      label: t('noDeposit'),
      value: t('itemsValue', { count: facts.withoutDeposit }),
    });
  if (facts.districts !== null && facts.districts.length > 0)
    rows.push({
      key: 'districts',
      label: t('districts'),
      value: t('districtsValue', { count: facts.districts.length }),
    });

  return (
    <section
      aria-labelledby="catalog-facts"
      data-catalog-facts=""
      className="border-ink/15 flex flex-col gap-10 border-t pt-10 sm:pt-14"
    >
      <div className="stack-section flex flex-col">
        <h2 id="catalog-facts" className="type-section [overflow-wrap:anywhere] hyphens-auto">
          {t('heading', { category: name, place })}
        </h2>
        {sentence && (
          <p data-facts-sentence="" className="max-w-lead text-ink/70">
            {sentence}
          </p>
        )}
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <table className="w-full self-start text-left">
          <caption className="type-label pb-3 text-left">{t('table')}</caption>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} data-fact={row.key} className="border-ink/15 border-t last:border-b">
                <th scope="row" className="text-ink/70 py-3 pr-4 font-normal">
                  {row.label}
                </th>
                <td className="py-3 text-right font-bold tabular-nums">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-col gap-10 max-lg:empty:hidden">
          {facts.districts && facts.districts.length > 0 && (
            <nav aria-labelledby="catalog-facts-districts">
              <h3 id="catalog-facts-districts" className="type-label pb-3 max-sm:pb-1">
                {t('byDistrict')}
              </h3>
              <ul className={listClass}>
                {facts.districts.map((district) => (
                  <li
                    key={`${district.city ?? ''}/${district.slug}`}
                    className="min-w-0 max-sm:flex max-sm:items-center max-sm:gap-1.5"
                  >
                    <Link
                      href={districtHref(path, district)}
                      aria-label={t('districtLink', {
                        district: districtName(district, Boolean(city)),
                        count: district.count,
                      })}
                      className={linkClass}
                    >
                      {districtName(district, Boolean(city))}
                    </Link>{' '}
                    <span aria-hidden="true" className="text-ink/60 text-sm tabular-nums">
                      {district.count}
                    </span>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {others.length > 0 && (
            <nav aria-labelledby="catalog-facts-other">
              <h3 id="catalog-facts-other" className="type-label pb-3 max-sm:pb-1">
                {t('other', { place })}
              </h3>
              <ul className={listClass}>
                {others.map((other) => (
                  <li key={other.href} className="min-w-0">
                    <Link href={other.href} className={linkClass}>
                      {other.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
