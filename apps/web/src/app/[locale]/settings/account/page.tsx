import { setRequestLocale } from 'next-intl/server';
import { SettingsScreen } from '@/components/settings/SettingsScreen';
import { sectionMetadata } from '@/components/settings/section-metadata';

type Props = { params: Promise<{ locale: string }> };

export function generateMetadata({ params }: Props) {
  return sectionMetadata(params, 'account');
}

export default async function AccountSettingsPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return <SettingsScreen section="account" />;
}
