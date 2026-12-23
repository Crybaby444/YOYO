import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { SettingsNav } from '@/components/settings/SettingsNav';

type Props = { params: Promise<{ locale: string }>; children: ReactNode };

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });
  return { title: `${t('title')} · Yoyo`, robots: { index: false } };
}

/**
 * The settings: four sections, signed-in only (each page checks in the browser, see
 * RequireSession). From lg up an 18rem rail on the left (the account summary, the sections as a plain list)
 * and the open section beside it, its name the page's only heading. On a phone /settings is the list of
 * sections and each section is a page of its own with a way back.
 */
export default async function SettingsLayout({ params, children }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <main className="page page-y">
      <div className="layout-rail">
        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <SettingsNav variant="rail" />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
