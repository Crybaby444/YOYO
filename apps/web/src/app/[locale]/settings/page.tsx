import { setRequestLocale } from 'next-intl/server';
import { SettingsIndex } from '@/components/settings/SettingsIndex';

type Props = { params: Promise<{ locale: string }> };

/** /settings: the phone's list of sections; a laptop opens Profile (SettingsIndex). */
export default async function SettingsPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return <SettingsIndex />;
}
