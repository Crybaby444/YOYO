import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ConfirmEmailChangeView } from '@/components/auth/ConfirmEmailChangeView';
import { firstParam, type AuthPageProps } from '../search-params';

export async function generateMetadata({ params }: AuthPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.changeEmail' });
  return { title: `${t('title')} · Yoyo`, robots: { index: false }, referrer: 'no-referrer' };
}

export default async function ConfirmEmailChangePage({ params, searchParams }: AuthPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ConfirmEmailChangeView token={firstParam((await searchParams)['token'])} />;
}
