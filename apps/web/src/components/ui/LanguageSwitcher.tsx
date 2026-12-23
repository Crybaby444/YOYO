'use client';

import { LOCALES, type Locale } from '@yoyo/shared';
import { useSearchParams } from 'next/navigation';
import { flushSync } from 'react-dom';
import { useLocale, useTranslations } from 'next-intl';
import { Suspense, type MouseEvent, type ReactNode, useId } from 'react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useRememberLocale } from '@/lib/locale/use-locale-choice';
import { prefersReducedMotion } from '@/lib/motion';
import { shouldAnimateLanguageChange, switchLanguage } from './switch-language';
import { MENU_ITEM, MENU_PANEL, MENU_PILL, MENU_PILL_GROUPED, useMenuButton } from './use-menu-button';

/*
 * Language links are never prefetched. next-intl already skips it for the other languages; the link
 * to the current one (`/en` on an English page, which redirects to `/`) would otherwise be prefetched,
 * and when that prefetch is still on its way as the visitor picks Russian, its redirect resolves under
 * the new `ru` cookie, so "English" afterwards leads back to /ru.
 */

/**
 * Click handler for a language link: a plain click switches through the router inside the language
 * View Transition (see switch-language.ts), keeping the query and the scroll position. A click with
 * a modifier (new tab, new window) or on the current language is left to the link. Next mounts the
 * layout afresh for the new language, which drops the focus on the page body; it goes back to the
 * language pill of the new page.
 */
function useSwitchTo(href: string) {
  const router = useRouter();
  const current = useLocale();
  const remember = useRememberLocale();
  return (event: MouseEvent<HTMLAnchorElement>, locale: string) => {
    if (event.defaultPrevented || !isPlainClick(event) || locale === current) return;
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
        document
          .querySelector<HTMLElement>('[data-language-focus="menu-button"]')
          ?.focus({ preventScroll: true });
      },
    });
  };
}

/** A click that follows the link here: not one asking for a new tab or window. */
const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** The current page with its query, so a language switch keeps `?token=` of an email link, `?next=`… */
function useHere(): string {
  const pathname = usePathname();
  const query = useSearchParams()?.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** The current page without its query: what a statically rendered page shows before it hydrates. */
function HerePath({ children }: { children(href: string): ReactNode }) {
  return children(usePathname());
}

function HereWithQuery({ children }: { children(href: string): ReactNode }) {
  return children(useHere());
}

/**
 * Gives `children` the address of this page in another language. useSearchParams needs a Suspense
 * boundary on static pages; until it resolves, the links keep the path only.
 */
export function Here({ children }: { children(href: string): ReactNode }) {
  return (
    <Suspense fallback={<HerePath>{children}</HerePath>}>
      <HereWithQuery>{children}</HereWithQuery>
    </Suspense>
  );
}

/**
 * The language control at every width: a small sticker pill with the current language code that
 * opens a menu of the three languages, each written in its own language (WAI-ARIA menu button with
 * menuitemradio items). It keeps the current page and its query.
 */
export function LanguageSwitcher({
  className = '',
  grouped = false,
}: {
  className?: string;
  /** Inside the header's group of preferences: no outline of its own from lg. */ grouped?: boolean;
}) {
  return <Here>{(href) => <LanguageMenu href={href} className={className} grouped={grouped} />}</Here>;
}

function LanguageMenu({ href, className, grouped }: { href: string; className: string; grouped: boolean }) {
  const t = useTranslations('language');
  const current = useLocale();
  const {
    open,
    shown,
    placement,
    rootRef,
    buttonRef,
    menuRef,
    openMenu,
    closeMenu,
    onButtonKeyDown,
    onMenuKeyDown,
  } = useMenuButton();
  const menuId = useId();
  const switchTo = useSwitchTo(href);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        data-language-focus="menu-button"
        onClick={() => (open ? closeMenu({ refocus: false }) : openMenu('current'))}
        onKeyDown={onButtonKeyDown}
        className={`${MENU_PILL} ${grouped ? MENU_PILL_GROUPED : ''}`}
      >
        <LanguageSticker />
        {/* The name says the language in full and still contains the visible code (WCAG 2.5.3). */}
        <span className="sr-only">{t('current', { name: t(current) })}, </span>
        <span className="tabular-nums">{current}</span>
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          className="ease-yoyo hidden size-3 transition-transform duration-[250ms] group-aria-expanded:rotate-180 sm:block"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 4.5 6 7.5 9 4.5" />
        </svg>
      </button>

      <div
        ref={menuRef}
        id={menuId}
        role="menu"
        aria-label={t('label')}
        hidden={!shown}
        data-above={placement?.above ? 'true' : 'false'}
        onKeyDown={onMenuKeyDown}
        style={
          placement
            ? {
                left: placement.left,
                transformOrigin: `${placement.originX}px ${placement.above ? '100%' : '0'}`,
              }
            : { right: 0 }
        }
        className={`${MENU_PANEL} ${placement?.above ? 'bottom-full mb-2' : 'top-full mt-2'}`}
      >
        {LOCALES.map((locale) => {
          const checked = locale === current;
          return (
            <Link
              key={locale}
              href={href}
              locale={locale}
              prefetch={false}
              hrefLang={locale}
              lang={locale}
              role="menuitemradio"
              aria-checked={checked}
              tabIndex={-1}
              onClick={(event) => {
                if (!isPlainClick(event)) return; // a new tab or window: the menu stays
                if (checked) event.preventDefault();
                // Closed before the switch starts, so the page the transition captures has no menu.
                flushSync(() => closeMenu({ refocus: true, instant: true }));
                switchTo(event, locale);
              }}
              className={MENU_ITEM}
            >
              <span className="flex-1">{t(locale)}</span>
              <span aria-hidden="true" className="text-ink/70 text-xs tracking-[0.06em] uppercase">
                {locale}
              </span>
              <CheckSticker visible={checked} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** A small globe, drawn at the header icons' weight (about 1.3px on screen), that wobbles when the pill is hovered. */
function LanguageSticker() {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="hidden size-4 shrink-0 min-[360px]:block sm:size-[18px]"
    >
      <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.45" />
      <ellipse cx="10" cy="10" rx="3.6" ry="8.5" fill="none" stroke="currentColor" strokeWidth="1.45" />
      <path d="M1.8 7.2h16.4M1.8 12.8h16.4" fill="none" stroke="currentColor" strokeWidth="1.45" />
    </svg>
  );
}

/** The check of the current choice (a language, a country): a small chrome sticker; the others keep its room, empty. */
export function CheckSticker({ visible }: { visible: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`size-5 shrink-0 ${visible ? '' : 'invisible'}`}>
      <circle cx="10" cy="10" r="8.5" fill="var(--chrome)" stroke="#000" strokeWidth="1" />
      <path
        d="m6 10.3 2.7 2.7L14 7.6"
        fill="none"
        stroke="#000"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
