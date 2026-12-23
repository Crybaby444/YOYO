import type { Locale } from '@yoyo/shared';
import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { ToMyProfile } from '@/components/profile/ToMyProfile';
import { redirect } from '@/i18n/navigation';
import { savedHref, savedTabOf } from '@/lib/profile/links';

type Props = {
  params: Promise<{ locale: string; section?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { robots: { index: false } };

/**
 * The old "My space" addresses (owner, 2026-11-19: everything lives in the profile now) lead there; favourites
 * and follows to the Saved page (owner D7, 2026-12-11), which asks a visitor to sign in itself.
 */
const TAB_OF: Record<string, 'items' | 'shops'> = { lending: 'items', shops: 'shops' };

export default async function OldDashboard({ params, searchParams }: Props) {
  const { locale, section } = (await params) as { locale: Locale; section?: string[] };
  setRequestLocale(locale);
  const saved = savedTabOf(section?.[0]);
  if (saved) redirect({ href: savedHref(saved), locale });
  const raw = (await searchParams)['status'];
  const status = Array.isArray(raw) ? raw[0] : raw;
  return <ToMyProfile tab={TAB_OF[section?.[0] ?? ''] ?? 'items'} {...(status && { status })} />;
}
