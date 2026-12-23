import type { Locale } from '@yoyo/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FaqList, FaqTopics } from '@/components/pages/FaqList';
import { PageBanner } from '@/components/pages/PageBanner';
import { JsonLd } from '@/components/seo/JsonLd';
import { faqGroups, faqPageJsonLd } from '@/lib/faq';
import { alternates, pageMetadata } from '@/lib/seo';
import { CONTACT_EMAIL } from '@/lib/site';

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.faq' });
  return pageMetadata({
    locale: locale as Locale,
    path: '/faq',
    title: t('title'),
    description: t('description'),
  });
}

export default async function FaqPage({ params }: Params) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('faq');
  const groups = faqGroups(t);

  return (
    <main className="flex flex-1 flex-col">
      <JsonLd data={faqPageJsonLd(groups, alternates('/faq', locale as Locale).canonical)} />
      <PageBanner
        title={t('title')}
        lead={t.rich('lead', {
          email: CONTACT_EMAIL,
          mail: (chunks) => (
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold underline underline-offset-4">
              {chunks}
            </a>
          ),
        })}
      />
      <div className="overflow-x-clip">
        <div className="page page-y layout-rail reveal">
          <FaqTopics groups={groups} label={t('navLabel')} />
          <div className="flex min-w-0 flex-col gap-10 sm:gap-14">
            <FaqList groups={groups} />
            {/* The foot: "Before you write"; the address is in the lead and in the site footer. */}
            <aside className="border-ink/15 text-ink flex flex-col gap-3 border-t pt-6 sm:pt-8">
              <p className="text-ink/75 text-base font-medium">
                {t.rich('beforeYouWrite', {
                  link: (chunks) => (
                    <a href="#topics" className="text-ink font-bold underline underline-offset-4">
                      {chunks}
                    </a>
                  ),
                })}
              </p>
            </aside>
          </div>
        </div>
      </div>
    </main>
  );
}
