import {
  splitListingParam,
  type AvailableItem,
  type CatalogItem,
  type CategoryNode,
  type Locale,
} from '@yoyo/shared';
import { DemoNotice } from '@/components/item/DemoNotice';
import type { Metadata } from 'next';
import { notFoundMetadata } from '@/lib/not-found-metadata';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs, type Crumb } from '@/components/catalog/Breadcrumbs';
import { ShareButton } from '@/components/catalog/ShareButton';
import { ReportButton } from '@/components/reports/ReportButton';
import { RememberViewed } from '@/components/catalog/RememberViewed';
import { HeartButton } from '@/components/catalog/HeartButton';
import { formatEuros } from '@/lib/listings/money';
import { ListingCard } from '@/components/catalog/ListingCard';
import { BookingPanel } from '@/components/item/BookingPanel';
import { ContentLanguage } from '@/components/item/ContentLanguage';
import { Gallery } from '@/components/item/Gallery';
import { ItemFacts, ItemRules } from '@/components/item/ItemFacts';
import { AvailabilityCalendar } from '@/components/item/AvailabilityCalendar';
import { CancellationTimeline } from '@/components/item/CancellationTimeline';
import { PriceBreakdown } from '@/components/item/PriceBreakdown';
import { SectionTabs } from '@/components/item/SectionTabs';
import { listingSections, type SectionId } from '@/components/item/sections';
import { Steps } from '@/components/pages/Steps';
import { TRUST_LINK } from '@/components/trust/trust';
import { Link } from '@/i18n/navigation';
import { examplePrice } from '@/lib/item/example-price';
import { dealSteps } from '@/lib/deal-steps';
import type { ReactNode } from 'react';
import { OwnerCard } from '@/components/item/OwnerCard';
import { StickySide } from '@/components/item/StickySide';
import { ItemAnchors, ItemFactsLine, listingPromises } from '@/components/item/ItemHead';
import { TrustRows } from '@/components/trust/TrustRows';
import { JsonLd } from '@/components/seo/JsonLd';
import { Button } from '@/components/ui/Button';
import { categoryLink, categoryName, pathTo } from '@/lib/catalog/categories';
import { itemJsonLd } from '@/lib/catalog/item-json-ld';
import { loadCategories, loadItem, loadSearch } from '@/lib/catalog/server-api';
import { PHONE_FIT_CAPS, phoneFit } from '@/lib/display-fit';
import { itemSeo, seoMetadata, siteOrigin } from '@/lib/seo';
import { itemMetaDescription, type Translate } from '@/lib/seo-meta';
import { ReviewsFeed } from '@/components/reviews/ReviewsFeed';

type Props = { params: Promise<{ locale: string; id: string }> };

/** Similar items: the first of the same category, this one left out. */
const SIMILAR = 4;

async function load(param: string) {
  const { id } = splitListingParam(decodeURIComponent(param));
  return loadItem(id);
}

async function similarTo(categorySlug: string | undefined, id: string): Promise<CatalogItem[]> {
  if (!categorySlug) return [];
  const found = await loadSearch({ page: 1, category: categorySlug });
  return found.ok ? found.data.items.filter((item) => item.id !== id).slice(0, SIMILAR) : [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  const loaded = await load(id);
  if (!loaded.ok) return loaded.status === 404 ? notFoundMetadata(locale) : {};
  const t = await getTranslations({ locale, namespace: 'item' });
  const detail = loaded.data;
  const title = detail.listing.title ?? t('untitled');
  const seo = itemSeo(detail.listing, detail.available);
  if (!detail.available) return { title: `${title} · Yoyo`, ...seoMetadata(seo) };
  const cover = detail.listing.photos[0];
  // What people search for: the thing, "for rent", and where (SEO audit 2026-11-16: titles were the bare name).
  const place = [detail.listing.city, detail.listing.district].filter(Boolean).join(', ');
  // The price, the deposit and the place first, then the owner's words.
  const description = itemMetaDescription(t as unknown as Translate, {
    title,
    price: formatEuros(detail.listing.dailyCents ?? 0, locale),
    deposit: detail.listing.depositCents > 0 ? formatEuros(detail.listing.depositCents, locale) : null,
    place,
    description: detail.listing.description,
  });
  const searchTitle = place ? t('metaTitle', { title, place }) : t('metaTitleNoPlace', { title });
  return {
    title: `${searchTitle} · Yoyo`,
    description,
    ...seoMetadata(seo),
    openGraph: {
      type: 'website',
      siteName: 'Yoyo',
      url: seo.canonical,
      title,
      description,
      ...(cover ? { images: [{ url: cover.urls.card, width: 640, height: 480 }] } : {}),
    },
    twitter: { card: cover ? 'summary_large_image' : 'summary', title, description },
  };
}

/**
 * An item's page, `/listings/{id}-{slug}` under every language (the proxy has already sent a wrong
 * slug to the right address, and answered 410 for a removed item). Its texts are in the item's own
 * language (`lang` on them, and on `<html>`), everything around them in the page's.
 */
export default async function ItemPage({ params }: Props) {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  setRequestLocale(locale);
  const loaded = await load(id);
  if (!loaded.ok) {
    if (loaded.status === 404) notFound();
    throw new Error(`The item could not be loaded (${loaded.status})`);
  }
  const t = await getTranslations('item');
  const tCatalog = await getTranslations('catalog');
  const tree = await loadCategories();
  const path = tree.ok ? pathTo(tree.data, loaded.data.listing.categoryId) : [];
  const category = path.at(-1);
  const detail = loaded.data;
  const title = detail.listing.title ?? t('untitled');
  const similar = await similarTo(category?.slug, detail.listing.id);
  const crumbs: Crumb[] = [
    { label: tCatalog('breadcrumbs.home'), href: '/' },
    { label: tCatalog('breadcrumbs.catalog'), href: '/c' },
    ...path.map((step) => ({ label: categoryName(step, locale), href: categoryLink(step, locale) })),
    { label: title },
  ];

  return (
    <main className="page page-y stack-page">
      <ContentLanguage lang={detail.listing.contentLocale} />
      <Breadcrumbs items={crumbs} label={tCatalog('breadcrumbs.label')} />
      {detail.available ? (
        <Available item={detail} title={title} category={category} locale={locale} />
      ) : (
        <section className="border-ink/15 rounded-media bg-surface flex flex-col items-start gap-4 border border-dashed p-6 sm:p-10">
          <p className="bg-ink text-canvas rounded-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold uppercase before:size-1.5 before:rounded-full before:bg-[var(--chrome)] before:content-['']">
            {t('away.badge')}
          </p>
          <h1
            className="type-title [overflow-wrap:anywhere] hyphens-auto"
            lang={detail.listing.contentLocale}
          >
            {title}
          </h1>
          <p className="max-w-lead text-lg">{t('away.body')}</p>
          <Button variant="ghost" href={category ? categoryLink(category, locale) : '/c'}>
            {category ? t('away.category', { name: categoryName(category, locale) }) : t('away.catalog')}
          </Button>
        </section>
      )}
      {similar.length > 0 && (
        <section aria-labelledby="similar" className="stack-section border-ink/15 border-t pt-8 sm:pt-14">
          <h2 id="similar" className="type-section">
            {t('similar')}
          </h2>
          <ul className="grid-cards">
            {similar.map((item) => (
              <li key={item.id}>
                <ListingCard item={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* After the similar items, as the concept's foot: the quiet way to report the listing. */}
      {detail.available && (
        <ReportButton
          target="LISTING"
          id={detail.listing.id}
          ownerId={detail.owner.id}
          className="self-start"
        />
      )}
    </main>
  );
}

/** Below lg the booking box follows these sections; the rest come after it. */
const BEFORE_BOX: ReadonlySet<SectionId> = new Set(['about', 'details', 'rules', 'price']);

async function Available({
  item,
  title,
  category,
  locale,
}: {
  item: AvailableItem;
  title: string;
  category: CategoryNode | undefined;
  locale: Locale;
}) {
  const t = await getTranslations('item');
  const tr = await getTranslations('reviews');
  const { listing, owner } = item;
  const seo = itemSeo(listing, true);
  const ts = await getTranslations('item.sections');
  const tMarket = await getTranslations('market');
  const attributes = category?.attributes ?? [];
  const sections = listingSections(item, attributes);
  const example = examplePrice(item);
  const content: Record<SectionId, ReactNode> = {
    about: (
      <>
        <h2 id="about-title" className="type-block">
          {t('about')}
        </h2>
        <p
          className="max-w-read text-lg leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line"
          lang={listing.contentLocale}
        >
          {listing.description}
        </p>
      </>
    ),
    details: <ItemFacts listing={listing} attributes={attributes} />,
    rules: <ItemRules listing={listing} />,
    price: (
      <>
        <h2 id="price-title" className="type-block">
          {ts('price')}
        </h2>
        {example && (
          <div className="max-w-read">
            <PriceBreakdown
              quote={example}
              depositCents={listing.depositCents}
              title={t('price.example', { days: example.days })}
            />
          </div>
        )}
      </>
    ),
    cancellation: <CancellationTimeline policy={listing.cancellationPolicy} />,
    owner: <OwnerCard owner={owner} />,
    how: (
      <>
        <h2 id="how-title" className="type-block">
          {ts('how')}
        </h2>
        <Steps label={ts('how')} items={dealSteps(tMarket, 'rent')} />
        <Link
          href={TRUST_LINK}
          className="self-start text-sm font-bold underline decoration-1 underline-offset-4 max-sm:-my-3 max-sm:py-3"
        >
          {t('how.more')}
        </Link>
      </>
    ),
    availability: (
      <>
        <h2 id="availability-title" className="type-block">
          {ts('availability')}
        </h2>
        <p className="text-ink/75 m-0 text-sm">{t('availability.lead')}</p>
        <AvailabilityCalendar
          blocked={item.blocked}
          today={item.booking.today}
          maxAdvanceDays={item.booking.maxAdvanceDays}
        />
      </>
    ),
    reviews: (
      <ReviewsFeed
        source={{ kind: 'listing', id: listing.id }}
        heading={
          <h2 id="reviews-title" className="type-block m-0">
            {tr('itemHeading')}
          </h2>
        }
      />
    ),
  };
  return (
    <>
      <JsonLd data={itemJsonLd(item, siteOrigin(), seo.canonical)} />
      <RememberViewed
        item={{
          id: listing.id,
          title,
          dailyCents: listing.dailyCents ?? 0,
          weeklyDiscountPercent: listing.weeklyDiscountPercent,
          country: listing.country,
          depositCents: listing.depositCents,
          condition: listing.condition,
          city: listing.city,
          district: listing.district,
          categoryId: listing.categoryId,
          cover: listing.photos[0]?.urls ?? null,
          ownerId: owner.id,
          contentLocale: listing.contentLocale,
          publishedAt: listing.publishedAt,
          rating: item.rating,
          reviewCount: item.reviewCount,
          demo: item.demo,
          ownerVerified: owner.identityVerified,
          photoCount: listing.photos.length,
        }}
      />
      {/* The item's own split: the photos and the story on the left, the booking box beside them. Below lg it is
          one column and the box stands right after the price, where its example is. */}
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-8 xl:gap-12">
        <div className="contents min-w-0 flex-col lg:flex lg:gap-8">
          <div className="flex flex-col gap-3">
            <Gallery listingId={listing.id} title={title} photos={listing.photos} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <ItemAnchors hasPlace={Boolean(listing.city || listing.district)} />
              </div>
              <div className="flex shrink-0 gap-2">
                <ShareButton title={title} />
                <HeartButton listingId={listing.id} title={title} className="shrink-0" />
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-3 max-lg:mt-8 max-sm:@container">
            <h1
              className={`type-title min-w-0 [overflow-wrap:anywhere] hyphens-auto ${PHONE_FIT_CAPS}`}
              style={phoneFit(title, { min: '1.25rem', max: 'var(--text-display-l)', locale })}
              lang={listing.contentLocale}
            >
              {title}
            </h1>
            {/* Phones: the box is far below (after the story and the facts); say the price here and lead to it. */}
            <a
              href="#booking"
              className="flex flex-wrap items-baseline gap-x-3 gap-y-1 max-sm:min-h-11 max-sm:content-center lg:hidden"
            >
              <span className="font-display text-3xl leading-none font-black uppercase tabular-nums">
                {t('booking.perDay', { price: formatEuros(listing.dailyCents ?? 0, locale) })}
              </span>
              <span className="text-sm font-semibold underline decoration-1 underline-offset-4">
                {listing.depositCents > 0
                  ? t('booking.deposit', { amount: formatEuros(listing.depositCents, locale) })
                  : t('booking.noDeposit')}
              </span>
            </a>
            <ItemFactsLine listing={listing} categoryName={category && categoryName(category, locale)} />
          </div>
          <div className="border-ink/15 border-t pt-6 max-lg:mt-8">
            <TrustRows variant="rows" {...listingPromises(item)} />
          </div>
          <SectionTabs ids={sections} />
          <div className="contents flex-col lg:flex">
            {sections.map((id) => (
              <section
                key={id}
                id={id}
                // The booking box beside it is the region called "Price": two of one name are no landmarks.
                aria-labelledby={id === 'owner' || id === 'price' ? undefined : `${id}-title`}
                aria-label={id === 'owner' ? ts('owner') : undefined}
                className={`border-ink/15 flex scroll-mt-36 flex-col gap-4 border-t py-8 first:border-t-0 first:pt-8 max-lg:last:pb-0 sm:py-12 ${BEFORE_BOX.has(id) ? '' : 'max-lg:order-2'}`}
              >
                {content[id]}
              </section>
            ))}
          </div>
        </div>
        {/* Sticky beside the story; a column taller than the screen sticks by its end (StickySide). */}
        <StickySide className="stack-sheets max-lg:order-1 max-lg:mb-6">
          {item.demo ? (
            <DemoNotice />
          ) : (
            <BookingPanel item={item} similarPath={category ? categoryLink(category, locale) : undefined} />
          )}
        </StickySide>
      </div>
    </>
  );
}
