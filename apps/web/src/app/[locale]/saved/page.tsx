import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SavedView } from '@/components/saved/SavedView';
import { PageHeader } from '@/components/ui/PageHeader';
import { RequireSession } from '@/lib/session/RequireSession';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'saved' });
  return { title: `${t('title')} · Yoyo`, robots: { index: false } };
}

/**
 * What you keep for yourself (owner D7, 2026-12-11): the items you saved with the heart and the people you
 * follow. Private: signed-in only (RequireSession sends a visitor to sign in and back here).
 */
export default async function SavedPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('saved');
  return (
    <main className="page page-y stack-page flex-1">
      <PageHeader title={t('title')} />
      <RequireSession>
        <SavedView />
      </RequireSession>
    </main>
  );
}
