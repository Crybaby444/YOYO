import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EmailCodeFlow } from '@/components/auth/flow/EmailCodeFlow';
import { parseStep } from '@/components/auth/flow/steps';
import { firstParam, type AuthPageProps } from '../search-params';

export async function generateMetadata({ params }: AuthPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.flow.email' });
  return { title: `${t('title')} · Yoyo`, robots: { index: false } };
}

/**
 * Sign in and sign up are one flow with a code from the email, at one address (/register moves
 * here for good, page-redirects.ts): `?step=code|about|id`, `?next=`. The password forms are at /login/password
 * and /register/password.
 */
export default async function LoginPage({ params, searchParams }: AuthPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;
  return (
    <EmailCodeFlow
      step={parseStep(firstParam(query['step']))}
      next={firstParam(query['next'])}
      oauthError={firstParam(query['oauthError'])}
    />
  );
}
