import { setRequestLocale } from 'next-intl/server';
import { SettingsScreen } from '@/components/settings/SettingsScreen';
import { sectionMetadata } from '@/components/settings/section-metadata';

type Props = { params: Promise<{ locale: string }> };

export function generateMetadata({ params }: Props) {
  return sectionMetadata(params, 'security');
}

export default async function SecuritySettingsPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return <SettingsScreen section="security" />;
}
