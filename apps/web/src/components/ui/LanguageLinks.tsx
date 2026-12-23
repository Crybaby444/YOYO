'use client';

import { LOCALES, type Locale } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import type { MouseEvent } from 'react';
import { shouldAnimateLanguageChange, switchLanguage } from '@/components/ui/switch-language';
import { Here } from '@/components/ui/LanguageSwitcher';
import { Link, useRouter } from '@/i18n/navigation';
import { useRememberLocale } from '@/lib/locale/use-locale-choice';
import { prefersReducedMotion } from '@/lib/motion';

/**
 * The three languages as one segmented row of links (EN / LV / RU, each named in its own language), with the
 * same animated switch as the header's menu. Used in the phone menu (owner, Claude Design `HeaderPhoneMenu`). After a switch the focus returns to the current
 * language, where the person was.
 */
export function LanguageLinks({ label, className = '' }: { label: string; className?: string }) {
  // The page with its query, as the header's menu keeps it (`?next=`, the `?token=` of an email link).
  return <Here>{(href) => <LanguageRow href={href} label={label} className={className} />}</Here>;
}

function LanguageRow({ href, label, className }: { href: string; label: string; className: string }) {
  const t = useTranslations('language');
  const current = useLocale();
  const router = useRouter();
  const remember = useRememberLocale();

  function onClick(event: MouseEvent<HTMLAnchorElement>, locale: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (locale === current) return;
    event.preventDefault();
    remember(locale as Locale);
    void switchLanguage({
      locale,
      navigate: () => router.push(href, { locale, scroll: false }),
      animate: shouldAnimateLanguageChange(
        prefersReducedMotion(),
        typeof document.startViewTransition === 'function',
      ),
      afterSwitch: () => {
        if (document.activeElement && document.activeElement !== document.body) return;
        // The phone menu closes with the page in the new language: the focus goes back to its button then,
        // as when the menu closes any other way, never to the top of the page.
        // The new page has the row too, in its closed menu: only a target on screen can take the focus.
        const target = Array.from(
          document.querySelectorAll<HTMLElement>('[data-language-link="current"], [data-phone-menu-button]'),
        ).find((element) => element.getClientRects().length > 0);
        target?.focus({ preventScroll: true });
      },
    });
  }

  return (
    <nav
      aria-label={label}
      className={`bg-surface rounded-pill flex shadow-[inset_0_0_0_1px_var(--ink-15)] ${className}`}
    >
      {LOCALES.map((locale) => {
        const active = locale === current;
        return (
          <Link
            key={locale}
            href={href}
            locale={locale}
            prefetch={false}
            hrefLang={locale}
            lang={locale}
            // The name in its own language, then the visible code, so a voice command of what is seen works (WCAG 2.5.3).
            aria-label={`${t(locale)}, ${locale}`}
            aria-current={active ? 'true' : undefined}
            data-language-link={active ? 'current' : undefined}
            onClick={(event) => onClick(event, locale)}
            className={`rounded-pill inline-flex h-11 min-w-11 items-center justify-center text-sm font-bold tracking-[0.04em] uppercase transition-colors duration-200 ${
              active ? 'bg-accent text-accent-fg' : 'text-ink hover:bg-ink/[0.06]'
            }`}
          >
            {locale}
          </Link>
        );
      })}
    </nav>
  );
}
