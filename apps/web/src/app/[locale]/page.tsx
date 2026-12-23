import type { CatalogQuery, Locale } from '@yoyo/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CategoriesSlide } from '@/components/home-slides/CategoriesSlide';
import { FeeSlide } from '@/components/home-slides/FeeSlide';
import { HomeHero } from '@/components/home-slides/HomeHero';
import { HowSlide } from '@/components/home-slides/HowSlide';
import { NearSlide } from '@/components/home-slides/NearSlide';
import { QuestionsSlide } from '@/components/home-slides/QuestionsSlide';
import { RecentSlide } from '@/components/home-slides/RecentSlide';
import { ReviewsSlide } from '@/components/home-slides/ReviewsSlide';
import { LendCalculator } from '@/components/market/LendCalculator';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  loadCategories,
  loadCategoryOverview,
  loadListingReviews,
  loadSearch,
} from '@/lib/catalog/server-api';
import { HOME_QUESTIONS, faqItems } from '@/lib/faq';
import { PUBLIC_FEES } from '@/lib/fees';
import { homeCategories } from '@/lib/home/categories';
import { homeReviews } from '@/lib/home/reviews';
import { pageMetadata } from '@/lib/seo';
import { CONTACT_EMAIL, SITE_URL } from '@/lib/site';

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.home' });
  return pageMetadata({
    locale: locale as Locale,
    path: '/',
    title: t('title'),
    description: t('description'),
    brand: false,
  });
}

/** Who runs the site and how to search it, for search engines (schema.org). */
function structuredData(description: string) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'Yoyo',
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icon.svg`,
      email: CONTACT_EMAIL,
      areaServed: ['LV', 'EE', 'LT'],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: 'Yoyo',
      url: `${SITE_URL}/`,
      description,
      inLanguage: ['en', 'lv', 'ru'],
      publisher: { '@id': `${SITE_URL}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/search?q={query}`,
        'query-input': 'required name=query',
      },
    },
  ];
}

/**
 * The home: every block answers a question a renter
 * or a lender really has, once, with real things where it can (owner, 2026-12-18: "больше смысла во всём и убрать
 * то, что не имеет смысла"). Every block below the first is a chapter as high as what it holds, a hairline above
 * it on the one ground (`HomeSlide ruled`), laid out on the 12 columns from the left (`home-grid`, `HOME_COLS`):
 *
 *   1. the first screen — the still YOYO wordmark centred, "Find a thing" / "Lend an item" at the bottom right;
 *   2. just listed — the newest thing big as a sentence (its price a day and its place), the next few as rows
 *      (`NearSlide`);
 *   3. recently viewed — only when this browser opened something;
 *   4. what people rent — eight top categories with the newest listing's photo;
 *   5. how a deal goes — Renting | Lending, four steps each, the texts How it works reads;
 *   6. your things can earn — the calendar calculator: the lender's turn;
 *   7. what the fee pays for — the settings' fee once, and what every deal has, as sentences (`FeeSlide`);
 *   8. what people say after a deal — real public reviews, hidden with fewer than three;
 *   9. what people ask before their first deal — six of the FAQ's questions.
 *
 * Not here on purpose: the facts strip, What Yoyo is (a second slogan),
 * People (drawings, not people), four promises / every deal is protected / the price (one idea told three times,
 * now What the fee pays for) and Cities; since 2026-12-18 (owner) also the hero's promise, Near you's count
 * heading and city pills, and the closing call. Block order: e2e/home-blocks.spec.ts (`HOME_ORDER`).
 */
export default async function HomePage({ params }: Params) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const [meta, t, tFaq, newest, tree, overview] = await Promise.all([
    getTranslations('pages.home'),
    getTranslations('market'),
    getTranslations('faq'),
    loadSearch({ sort: 'new', page: 1 } as CatalogQuery),
    loadCategories(),
    loadCategoryOverview(),
  ]);
  const fresh = newest.ok ? newest.data.items : [];
  const reviews = await homeReviews(fresh, loadListingReviews);
  const shelf = tree.ok ? homeCategories(tree.data, overview) : [];

  return (
    <main className="flex flex-1 flex-col" data-market-home="">
      <JsonLd data={structuredData(meta('description'))} />

      <HomeHero />

      <NearSlide items={fresh} />

      <RecentSlide />

      <CategoriesSlide tiles={shelf} locale={locale} />

      <HowSlide />

      <LendCalculator />

      <FeeSlide fees={PUBLIC_FEES} />

      <ReviewsSlide reviews={reviews} />

      <QuestionsSlide
        items={faqItems(tFaq, HOME_QUESTIONS, PUBLIC_FEES)}
        title={t('questions.title')}
        all={t('questions.all')}
      />
    </main>
  );
}
