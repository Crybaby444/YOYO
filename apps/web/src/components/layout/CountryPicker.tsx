'use client';

import { COUNTRY_CODES, countryName, type Country } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { flushSync } from 'react-dom';
import { useId, useTransition } from 'react';
import { CheckSticker } from '@/components/ui/LanguageSwitcher';
import {
  MENU_ITEM,
  MENU_PANEL,
  MENU_PILL,
  MENU_PILL_GROUPED,
  useMenuButton,
} from '@/components/ui/use-menu-button';
import { useRouter } from '@/i18n/navigation';
import { saveCountry } from '@/lib/country/country';

/**
 * The country the catalog shows (owner: the Baltic states since 2026-11-19, one country at a time; nobody in Riga
 * rents from Paris), chosen the same way as the language (owner, 2026-11-29): a small pill with a pin and the
 * code that opens a menu under it, every country by its name in the page's language with its code, the current
 * one checked (WAI-ARIA menu button with menuitemradio items, the same behaviour as the language: useMenuButton).
 * The choice is kept in a cookie and the page is drawn again in that country.
 */
export function CountryPicker({
  country,
  grouped = false,
  variant = 'pill',
}: {
  country: Country;
  /** Inside the header's group of preferences: no outline of its own from lg. */ grouped?: boolean;
  /** `menu`: the phone menu's row, the country by its full name, no outline (owner, Claude Design menu). */
  variant?: 'pill' | 'menu';
}) {
  const inMenu = variant === 'menu';
  const t = useTranslations('country');
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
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
  const named = COUNTRY_CODES.map((code) => ({ code, name: countryName(code, locale) })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );

  function choose(code: Country) {
    flushSync(() => closeMenu({ refocus: true, instant: true }));
    if (code === country) return;
    saveCountry(code);
    start(() => router.refresh());
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-busy={pending || undefined}
        data-country-picker=""
        onClick={() => (open ? closeMenu({ refocus: false }) : openMenu('current'))}
        onKeyDown={onButtonKeyDown}
        className={
          inMenu
            ? 'group text-ink inline-flex min-h-11 items-center gap-1.5 text-base font-bold'
            : `${MENU_PILL} ${grouped ? MENU_PILL_GROUPED : ''}`
        }
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-4 shrink-0 sm:size-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </svg>
        {/* The name read out holds the visible code too (WCAG 2.5.3, label in name). */}
        <span className="sr-only">{t('button', { name: countryName(country, locale) })} </span>
        {inMenu ? (
          <span aria-hidden="true">{countryName(country, locale)}</span>
        ) : (
          <span className="tabular-nums">{country}</span>
        )}
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          className={`ease-yoyo size-3 transition-transform duration-[250ms] group-aria-expanded:rotate-180 ${inMenu ? 'block' : 'hidden sm:block'}`}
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
        aria-label={t('title')}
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
        {named.map(({ code, name }) => {
          const checked = code === country;
          return (
            <button
              key={code}
              type="button"
              role="menuitemradio"
              aria-checked={checked}
              tabIndex={-1}
              data-typeahead={code}
              onClick={() => choose(code)}
              className={MENU_ITEM}
            >
              <span className="flex-1">{name}</span>
              <span aria-hidden="true" className="text-ink/70 text-xs tracking-[0.06em] uppercase">
                {code}
              </span>
              <CheckSticker visible={checked} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
