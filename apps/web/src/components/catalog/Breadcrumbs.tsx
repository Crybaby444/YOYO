import type { Locale } from '@yoyo/shared';
import { useLocale } from 'next-intl';
import { JsonLd } from '@/components/seo/JsonLd';
import { Link } from '@/i18n/navigation';
import { breadcrumbJsonLd } from '@/lib/seo';

export type Crumb = { label: string; href?: string };

/**
 * Where a page sits in the catalog (W03 §E): Home › Catalog › Category › Subcategory › Item, by the
 * category tree, not by how the visitor came. The last crumb is the page itself. Search engines get the
 * same trail as a BreadcrumbList. On a phone it is one row that scrolls sideways, with 44px links.
 */
export function Breadcrumbs({ items, label }: { items: Crumb[]; label: string }) {
  const locale = useLocale() as Locale;
  return (
    <nav aria-label={label} className="min-w-0 text-sm max-sm:-my-3">
      <JsonLd data={breadcrumbJsonLd(items, locale)} />
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 max-sm:-mx-5 max-sm:[scrollbar-width:none] max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-5 max-sm:[&::-webkit-scrollbar]:hidden">
        {items.map((crumb, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5 max-sm:shrink-0">
              {crumb.href && !last ? (
                <Link
                  href={crumb.href}
                  className="rounded-pill inline-flex min-h-6 items-center [overflow-wrap:anywhere] underline-offset-4 hover:underline max-sm:relative max-sm:min-h-11 max-sm:after:absolute max-sm:after:inset-y-0 max-sm:after:left-1/2 max-sm:after:w-[calc(100%+0.75rem)] max-sm:after:min-w-11 max-sm:after:-translate-x-1/2"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current={last ? 'page' : undefined}
                  className="font-bold [overflow-wrap:anywhere] max-sm:max-w-[60vw] max-sm:truncate"
                >
                  {crumb.label}
                </span>
              )}
              {!last && (
                <span aria-hidden="true" className="text-ink/60">
                  ›
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
