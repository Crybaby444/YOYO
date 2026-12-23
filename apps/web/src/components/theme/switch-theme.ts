import { parseThemePreference, THEME_COOKIE, type ResolvedTheme } from '@yoyo/shared';
import { DURATION, EASE_YOYO } from '@/lib/motion';
import { GROUND } from './ground';

export type Point = { x: number; y: number };

/** The circle reveal (owner, 2026-12-14): 450 ms, off with reduced motion. */
export const REVEAL_MS = DURATION.slow;

/** The circular reveal runs only when motion is welcome and the browser can do it. */
export function shouldAnimateThemeChange(
  prefersReducedMotion: boolean,
  supportsViewTransition: boolean,
): boolean {
  return !prefersReducedMotion && supportsViewTransition;
}

/**
 * Pins a chosen theme on <html> (tokens.css sets `color-scheme` from `data-theme`). Without the attribute
 * (no choice yet) `color-scheme: light dark` lets the browser follow the OS by itself, live; once a person
 * has chosen there is no way back to that, so this never removes it.
 *
 * The browser bar (`<meta name="theme-color">`, Safari's tab bar among others) and `<meta name="color-scheme">`
 * take the choice too, as the server renders them for it (layout.tsx generateViewport). Otherwise they kept the
 * old theme until the next language switch rendered them anew, and the bar changed colour then. The tags
 * stay where Next put them; only their content changes.
 */
export function setThemeAttribute(theme: ResolvedTheme): void {
  document.documentElement.dataset['theme'] = theme;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', GROUND[theme]);
  }
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
}

/**
 * The choice stored in the `yoyo-theme` cookie now, which the server renders on the next request; null without
 * one. The cookie is the whole site's, so another tab (or locally another port of localhost) may have changed it.
 */
export function storedTheme(cookies: string = document.cookie): ResolvedTheme | null {
  const raw = cookies
    .split(/;\s*/)
    .find((pair) => pair.startsWith(`${THEME_COOKIE}=`))
    ?.slice(THEME_COOKIE.length + 1);
  const preference = parseThemePreference(raw);
  return preference === 'system' ? null : preference;
}

/**
 * The OS theme. CSS follows it by itself (`light-dark()`); the switch reads it only to know what is on screen,
 * so the circle runs for a real change and nothing else.
 */
export const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

export function systemTheme(): ResolvedTheme {
  return window.matchMedia(SYSTEM_DARK_QUERY).matches ? 'dark' : 'light';
}

/**
 * Calls `onChange` when the theme on screen may have changed: `data-theme` changed on <html> (a choice), or
 * the OS switched (followed while nothing is chosen). Used by the switch's state and by the 3D stage of What
 * is Yoyo, which paints its letters and yo-yo from the tokens (home/stage/repaint). Returns the stop.
 */
export function subscribeToScreenTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const media = window.matchMedia(SYSTEM_DARK_QUERY);
  media.addEventListener('change', onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', onChange);
  };
}

/** The theme on screen now: the pinned one, else the OS's. */
export function themeOnScreen(): ResolvedTheme {
  const pinned = document.documentElement.dataset['theme'];
  return pinned === 'light' || pinned === 'dark' ? pinned : systemTheme();
}

/**
 * Puts a theme on screen in one step: every CSS transition is off (`html[data-theme-instant]`) while
 * the colours change, and back on two frames later, so no text passes through unreadable half-way
 * colours. The visible change, when there is one, is the view transition's circle.
 */
export function applyThemeInstantly(apply: () => void): void {
  const html = document.documentElement;
  html.setAttribute('data-theme-instant', '');
  apply();
  void getComputedStyle(html).color; // land the new colours while transitions are off
  requestAnimationFrame(() => requestAnimationFrame(() => html.removeAttribute('data-theme-instant')));
}

/**
 * Applies a theme change, optionally as a circle that grows from `origin` (the control that was used)
 * until it covers the farthest corner of the viewport. Flat: the new page is clipped, nothing fades.
 */
export function switchTheme(apply: () => void, origin: Point, animate: boolean): void {
  if (!animate) {
    applyThemeInstantly(apply);
    return;
  }

  const radius = Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y),
  );
  const transition = document.startViewTransition(() => applyThemeInstantly(apply));
  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${origin.x}px ${origin.y}px)`,
            `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
          ],
        },
        { duration: REVEAL_MS, easing: EASE_YOYO, pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {
      // The transition was skipped (e.g. the tab is hidden); the theme is already applied.
    });
}
