'use client';

import type { Locale } from '@yoyo/shared';
import { useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import { shouldAnimateLanguageChange, switchLanguage } from '@/components/ui/switch-language';
import { usePathname, useRouter } from '@/i18n/navigation';
import { readLocaleChoice, suggestLocale } from '@/lib/locale/choice';
import { useRememberLocale } from '@/lib/locale/use-locale-choice';
import { prefersReducedMotion } from '@/lib/motion';
import TEXTS from '../../../messages/language-suggestion.json';
import { CONSENT_EVENT, GA_ID, readConsent } from '@/lib/analytics/consent';
import { useSession } from '@/lib/session/SessionProvider';

/**
 * The polite alternative to a language redirect: every URL serves its own language, and on a first
 * visit whose browser prefers another language the site has (navigator.languages), a small bar asks,
 * in that language, whether to switch. Either answer is remembered (NEXT_LOCALE cookie, and the
 * profile when signed in), so it asks once. It never switches on its own.
 *
 * It sits at the bottom of the screen over the page, so showing it after hydration moves nothing.
 */
export function LanguageSuggestion() {
  const pageLocale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const remember = useRememberLocale();
  const [suggested, setSuggested] = useState<Locale | null>(null);
  // Signed in, the language is already a choice: the profile keeps it (an admin was asked on every visit).
  const { status } = useSession();
  const signedIn = status === 'authenticated';

  useEffect(() => {
    if (signedIn) return;
    let frame = 0;
    const decide = () => {
      // The cookie question comes first (one bar at a time at the bottom): wait for its answer.
      if (GA_ID && readConsent(document.cookie) === null) return setSuggested(null);
      // What the browser prefers is only known here, after hydration.
      const next = readLocaleChoice()
        ? null
        : suggestLocale(navigator.languages ?? [navigator.language], pageLocale);
      frame = requestAnimationFrame(() => setSuggested(next));
    };
    decide();
    window.addEventListener(CONSENT_EVENT, decide);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(CONSENT_EVENT, decide);
    };
  }, [pageLocale, signedIn]);

  if (!suggested || signedIn) return null;
  const text = TEXTS[suggested];

  function stay() {
    remember(pageLocale);
    setSuggested(null);
  }

  function go(locale: Locale) {
    remember(locale);
    setSuggested(null);
    const here = `${pathname}${window.location.search}`;
    void switchLanguage({
      locale,
      navigate: () => router.push(here, { locale, scroll: false }),
      animate: shouldAnimateLanguageChange(
        prefersReducedMotion(),
        typeof document.startViewTransition === 'function',
      ),
    });
  }

  return (
    <section
      lang={suggested}
      aria-label={text.label}
      data-language-suggestion=""
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {/* v16: a bar on the page's ground with an ink edge that floats over the page bottom: the question in the suggested language, the switch, stay. */}
      <div className="border-ink bg-canvas text-ink animate-toast-in rounded-float pointer-events-auto flex w-full max-w-2xl flex-wrap items-center gap-x-5 gap-y-3 border py-3 pr-3 pl-5 sm:rounded-full">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-[22px] shrink-0 fill-none stroke-current [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5M12 3.5C9.6 5.9 8.5 8.8 8.5 12s1.1 6.1 3.5 8.5" />
        </svg>
        <p className="m-0 min-w-0 flex-[1_1_14rem] text-base leading-snug font-semibold">{text.text}</p>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={stay}
            className="text-ink/75 hover:text-ink rounded-pill inline-flex min-h-10 items-center px-4 text-sm font-bold tracking-[0.03em] uppercase underline-offset-4 transition-colors duration-150 hover:underline"
          >
            {text.stay}
          </button>
          <button
            type="button"
            onClick={() => go(suggested)}
            className="bg-ink text-canvas rounded-pill ease-yoyo inline-flex min-h-10 items-center px-5 text-sm font-bold tracking-[0.03em] uppercase transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.96]"
          >
            {text.switch}
          </button>
        </div>
      </div>
    </section>
  );
}
