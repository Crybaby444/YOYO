import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { filterCount, type CatalogParams } from '@/lib/catalog/params';
import { EmptyState } from '@/components/ui/EmptyState';

/**
 * What to loosen, as one sentence: the lead and each thing that narrowed the search ("Try loosening the
 * search: widen the price range, use a shorter word"). Nothing to loosen, no line.
 */
export function looseningHint(params: CatalogParams, t: (key: string) => string): string | null {
  const tips = [
    params.from ? t('tipDates') : null,
    params.priceMin !== undefined || params.priceMax !== undefined ? t('tipPrice') : null,
    params.city ? t('tipCity') : null,
    params.q ? t('tipText') : null,
  ].filter((tip): tip is string => tip !== null);
  return tips.length > 0 ? `${t('body')} ${tips.join(', ')}` : null;
}

/**
 * Nothing found (W03 §H: a 200 with a clear empty state and somewhere to go, not a soft 404): the quiet
 * empty sheet, what to loosen, and links to reset or to the whole catalog. With no filter on (an empty category,
 * a word nobody used) there is nothing to reset: that button would open the same page.
 */
export async function EmptyResults({ params, resetHref }: { params: CatalogParams; resetHref: string }) {
  const t = await getTranslations('catalog.empty');
  const resets = filterCount(params) > 0 || params.page > 1;
  return (
    <EmptyState
      title={t('title')}
      body={looseningHint(params, (key) => t(key as never)) ?? undefined}
      action={
        <>
          {resets && (
            <Link
              href={resetHref}
              className="bg-ink text-canvas border-ink rounded-pill ease-yoyo inline-flex min-h-11 items-center border px-5 text-sm font-bold tracking-[0.03em] uppercase transition-transform duration-150 hover:-translate-y-0.5"
            >
              {t('reset')}
            </Link>
          )}
          <Link
            href="/c"
            className="border-ink bg-surface rounded-pill ease-yoyo inline-flex min-h-11 items-center border px-5 text-sm font-bold tracking-[0.03em] uppercase transition-transform duration-150 hover:-translate-y-0.5"
          >
            {t('allCategories')}
          </Link>
        </>
      }
    />
  );
}
