import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { routing } from '@/i18n/routing';

/**
 * What a 404 tells search engines and the browser tab: its own title in the page's language
 * instead of the home page's, the short line as the description, and never indexed.
 */
export async function notFoundMetadata(locale: string): Promise<Metadata> {
  const known = (routing.locales as readonly string[]).includes(locale) ? locale : routing.defaultLocale;
  const t = await getTranslations({ locale: known, namespace: 'notFound' });
  return {
    title: `${t('title')} · Yoyo`,
    description: t('body'),
    robots: { index: false, follow: true },
  };
}
