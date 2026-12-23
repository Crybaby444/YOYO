import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type { SettingsSectionKey } from '@/components/settings/sections';

/** "Security · Settings · Yoyo": the open section names the tab (robots come from the settings layout). */
export async function sectionMetadata(
  params: Promise<{ locale: string }>,
  section: SettingsSectionKey,
): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });
  return { title: `${t(`nav.${section}.label`)} · ${t('title')} · Yoyo` };
}
