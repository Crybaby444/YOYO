import type { Locale } from '@yoyo/shared';
import { permanentRedirect } from 'next/navigation';
import { localizedPath } from '@/lib/seo';

type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * One item page (owner, 2026-12-10): booking happens in the block on the listing, so the old booking
 * address moves permanently to /listings/[id], keeping the asked days (`?from=&to=`).
 */
export default async function BookItemPage({ params, searchParams }: Props) {
  const [{ locale, id }, query] = await Promise.all([params, searchParams]);
  const keep = new URLSearchParams();
  for (const key of ['from', 'to']) {
    const value = query[key];
    if (typeof value === 'string' && value) keep.set(key, value);
  }
  const qs = keep.size ? `?${keep.toString()}` : '';
  permanentRedirect(`${localizedPath(locale as Locale, `/listings/${encodeURIComponent(id)}`)}${qs}`);
}
