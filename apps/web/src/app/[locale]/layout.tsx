import { ServiceWorker } from '@/components/pwa/ServiceWorker';
import { manifestHref } from '@/lib/pwa/manifest';
import { currentCountry } from '@/lib/country/server';
import { Suspense } from 'react';
import { PageCounter } from '@/components/analytics/PageCounter';
import { AdminOnly } from '@/lib/session/AdminOnly';
import {
  LOCALES,
  parseThemePreference,
  SESSION_HINT_COOKIE,
  THEME_COOKIE,
  type Locale,
  type ThemePreference,
} from '@yoyo/shared';
import { ProfileIncompleteBanner } from '@/components/auth/ProfileIncompleteBanner';
import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { clientMessages } from '@/i18n/client-messages';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { DropCursor } from '@/components/motion/DropCursor';
import { freshLoadScript } from '@/components/motion/fresh-load';
import { PageFlood } from '@/components/motion/PageFlood';
import { KeepTitle } from '@/components/layout/KeepTitle';
import { LanguageSuggestion } from '@/components/layout/LanguageSuggestion';
import { Chrome } from '@/components/layout/Chrome';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { GROUND } from '@/components/theme/ground';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { SyncThemeWithProfile } from '@/components/theme/use-theme-choice';
import { ToastProvider } from '@/components/ui/Toast';
import { routing } from '@/i18n/routing';
import { CONTENT_LOCALE_HEADER } from '@/lib/page-headers';
import { QueryProvider } from '@/lib/session/QueryProvider';
import { SessionProvider } from '@/lib/session/SessionProvider';
import { SITE_URL } from '@/lib/site';
import '@/styles/fonts';
import '../globals.css';
import { Analytics, validGaId } from '@/components/analytics/Analytics';
import { ConsentBanner } from '@/components/analytics/ConsentBanner';

type LocaleParams = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** The person's theme choice from the `yoyo-theme` cookie; no cookie (or anything unknown) = follow the device. */
async function themePreference(): Promise<ThemePreference> {
  return parseThemePreference((await cookies()).get(THEME_COOKIE)?.value);
}

/** Whether this request carries the session hint cookie (a session may exist; SessionProvider `hinted`). */
async function sessionHinted(): Promise<boolean> {
  return (await cookies()).has(SESSION_HINT_COOKIE);
}

/**
 * The browser bar and the form controls follow the theme: one colour for an explicit choice,
 * else the light/dark pair, which the browser picks from the OS itself.
 */
export async function generateViewport(): Promise<Viewport> {
  const preference = await themePreference();
  return {
    themeColor:
      preference === 'system'
        ? [
            { media: '(prefers-color-scheme: light)', color: GROUND.light },
            { media: '(prefers-color-scheme: dark)', color: GROUND.dark },
          ]
        : GROUND[preference],
    colorScheme: preference === 'system' ? 'light dark' : preference,
    viewportFit: 'cover',
  };
}

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  // Relative URLs in page metadata (Open Graph images, alternates) resolve against the live site.
  return {
    metadataBase: new URL(SITE_URL),
    title: t('title'),
    description: t('description'),
    // Installable as an app (owner, 2026-11-26): each language's manifest opens it in that language.
    manifest: manifestHref(locale as Locale),
    // The tab icon and the Apple touch icon come from the files app/icon.svg and app/apple-icon.png.
    appleWebApp: { capable: true, title: 'Yoyo', statusBarStyle: 'black-translucent' },
  };
}

export default async function LocaleLayout({ children, params }: LocaleParams & { children: ReactNode }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  // An item page is in the item's own language (the proxy names it); the header, the footer and the
  // page's own words keep the interface language (`lang` on them).
  const content = (await headers()).get(CONTENT_LOCALE_HEADER);
  const htmlLang = content && (LOCALES as readonly string[]).includes(content) ? (content as Locale) : locale;
  // An explicit choice is in the server HTML (no flash, works without JS); "system" sets nothing and CSS
  // (`color-scheme: light dark`, tokens.css) follows the OS. No inline theme script.
  const theme = await themePreference();

  return (
    <html lang={htmlLang} data-theme={theme === 'system' ? undefined : theme} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: freshLoadScript }} />
      </head>
      <body className="text-ink flex min-h-dvh flex-col">
        <NextIntlClientProvider messages={clientMessages(await getMessages())}>
          <QueryProvider>
            <SessionProvider hinted={await sessionHinted()}>
              <ThemeProvider initialPreference={theme}>
                <ToastProvider>
                  <SyncThemeWithProfile />
                  <ServiceWorker />
                  <div lang={locale} className="contents">
                    <Chrome>
                      <SiteHeader country={await currentCountry()} />
                      <ProfileIncompleteBanner />
                    </Chrome>
                  </div>
                  <div lang={locale} className="flex flex-1 flex-col *:w-full">
                    {children}
                  </div>
                  <div lang={locale} className="contents">
                    <Chrome>
                      <SiteFooter />
                    </Chrome>
                  </div>
                  <AdminOnly />
                  <Suspense fallback={null}>
                    <PageCounter />
                  </Suspense>
                  <KeepTitle />
                  <DropCursor />
                  <PageFlood />
                  <LanguageSuggestion />
                  <ConsentBanner gaId={validGaId(process.env.NEXT_PUBLIC_GA_ID) ?? ''} />
                  <Analytics gaId={process.env.NEXT_PUBLIC_GA_ID} />
                </ToastProvider>
              </ThemeProvider>
            </SessionProvider>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
