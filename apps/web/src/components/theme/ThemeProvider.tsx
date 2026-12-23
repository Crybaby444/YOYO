'use client';

import { THEME_COOKIE, type ResolvedTheme, type ThemePreference } from '@yoyo/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { prefersReducedMotion } from '@/lib/motion';
import {
  applyThemeInstantly,
  setThemeAttribute,
  shouldAnimateThemeChange,
  storedTheme,
  subscribeToScreenTheme,
  switchTheme,
  themeOnScreen,
  type Point,
} from './switch-theme';

const ONE_YEAR_S = 365 * 24 * 60 * 60;

export type SetThemeOptions = {
  /** Where the circle grows from (the control used); the middle of the screen without one. */
  origin?: Point;
  /** False: no circle, e.g. when the profile's theme is applied on sign-in. */
  animate?: boolean;
};

type ThemeContextValue = {
  /** What the person chose: light or dark; "system" = no choice yet (or an old stored "system"): the OS theme. */
  preference: ThemePreference;
  /** What is on screen. */
  resolved: ResolvedTheme;
  /** Stores a choice (cookie) and puts it on screen. There is no way back to "no choice": two values only. */
  setPreference: (preference: ResolvedTheme, options?: SetThemeOptions) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Writes the choice for the server, which renders `<html data-theme>` from it on the next request. */
export function writeThemeCookie(theme: ResolvedTheme): void {
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${ONE_YEAR_S}; samesite=lax`;
}

/**
 * The theme toggle's state. The server already rendered
 * `<html data-theme>` from the `yoyo-theme` cookie (none without a choice, or for an old "system" value:
 * CSS follows the OS, live), so the first paint is right without any script; this provider only knows
 * what is on screen and stores a new choice.
 */
export function ThemeProvider({
  initialPreference,
  children,
}: {
  initialPreference: ThemePreference;
  children: ReactNode;
}) {
  const [preference, setPreferenceState] = useState<ThemePreference>(initialPreference);
  // The server cannot see the OS theme; for "system" it guesses light until the browser says.
  const resolved = useSyncExternalStore(subscribeToScreenTheme, themeOnScreen, () =>
    initialPreference === 'dark' ? 'dark' : 'light',
  );

  // The choice this tab last stored or took: its own cookie write is not "another tab's choice", even before
  // the circle has put it on <html>.
  const known = useRef<ThemePreference>(initialPreference);

  const setPreference = useCallback((next: ResolvedTheme, options: SetThemeOptions = {}) => {
    known.current = next;
    writeThemeCookie(next);
    setPreferenceState(next);
    const animate =
      options.animate !== false &&
      themeOnScreen() !== next &&
      shouldAnimateThemeChange(prefersReducedMotion(), typeof document.startViewTransition === 'function');
    const origin = options.origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    switchTheme(() => setThemeAttribute(next), origin, animate);
  }, []);

  // The cookie is the whole site's: a choice made in another tab is what the server renders here on the next
  // language switch, which then changed the theme half-way through the switch. The tab takes such a
  // choice as soon as it changes (CookieStore, where there is one) or the tab comes back (focus, visibility,
  // back/forward cache), without the circle.
  useEffect(() => {
    const follow = () => {
      const stored = storedTheme();
      if (!stored || stored === known.current) return;
      known.current = stored;
      setPreferenceState(stored);
      applyThemeInstantly(() => setThemeAttribute(stored));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') follow();
    };
    const cookieStore = (window as { cookieStore?: EventTarget }).cookieStore;
    window.addEventListener('focus', follow);
    window.addEventListener('pageshow', follow);
    document.addEventListener('visibilitychange', onVisible);
    cookieStore?.addEventListener('change', follow);
    return () => {
      window.removeEventListener('focus', follow);
      window.removeEventListener('pageshow', follow);
      document.removeEventListener('visibilitychange', onVisible);
      cookieStore?.removeEventListener('change', follow);
    };
  }, []);

  const value = useMemo(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved, setPreference],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside <ThemeProvider>');
  return value;
}
