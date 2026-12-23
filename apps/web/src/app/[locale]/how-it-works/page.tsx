import type { Locale } from '@yoyo/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HowItWorks } from '@/components/how-it-works/HowItWorks';
import { PUBLIC_FEES } from '@/lib/fees';
import { pageMetadata } from '@/lib/seo';

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.howItWorks' });
  return pageMetadata({
    locale: locale as Locale,
    path: '/how-it-works',
    title: t('title'),
    description: t('description'),
  });
}

/**
 * How it works, renting and lending on one page (owner: no separate /lend page).
 * No FAQPage data here: the questions have one home, /faq, and only it describes them.
 */
export default async function HowItWorksPage({ params }: Params) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <HowItWorks fees={PUBLIC_FEES} />;
}
