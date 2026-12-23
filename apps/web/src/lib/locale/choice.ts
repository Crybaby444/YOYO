import type { Locale } from '@yoyo/shared';

/**
 * The visitor's language choice. Every URL serves its own language (no redirect on
 * Accept-Language or on this cookie: routing.ts, `localeDetection: false`), so the cookie only
 * remembers what was chosen in a language menu. The API reads it, to send a failed Google sign-in back
 * to the right language.
 */
const LOCALE_COOKIE = 'NEXT_LOCALE';

/** A choice is kept for a year (the cookie policy says so). */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function writeLocaleChoice(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
}
