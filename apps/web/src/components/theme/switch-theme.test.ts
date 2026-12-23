import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyThemeInstantly,
  setThemeAttribute,
  shouldAnimateThemeChange,
  storedTheme,
  switchTheme,
  themeOnScreen,
} from './switch-theme';

afterEach(() => {
  delete document.documentElement.dataset['theme'];
  vi.unstubAllGlobals();
});

describe('shouldAnimateThemeChange', () => {
  it('animates only when motion is allowed and View Transitions are supported', () => {
    expect(shouldAnimateThemeChange(false, true)).toBe(true);
  });

  it('never animates for people who prefer reduced motion', () => {
    expect(shouldAnimateThemeChange(true, true)).toBe(false);
    expect(shouldAnimateThemeChange(true, false)).toBe(false);
  });

  it('falls back to an instant switch without View Transitions', () => {
    expect(shouldAnimateThemeChange(false, false)).toBe(false);
  });
});

describe('setThemeAttribute', () => {
  it('pins the chosen theme on <html>', () => {
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false); // no choice: CSS follows the OS
    setThemeAttribute('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    setThemeAttribute('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });
});

describe('setThemeAttribute and the browser bar (T-089)', () => {
  it('gives the bar and the form controls the chosen theme, as the server renders them for it', () => {
    document.head.innerHTML =
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f4f1e6">' +
      '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b0e19">' +
      '<meta name="color-scheme" content="light dark">';
    setThemeAttribute('dark');
    const bars = [...document.querySelectorAll('meta[name="theme-color"]')];
    expect(bars.map((m) => m.getAttribute('content'))).toEqual(['#0b0e19', '#0b0e19']);
    expect(bars).toHaveLength(2); // the tags stay where Next put them
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('dark');
    setThemeAttribute('light');
    expect(bars.map((m) => m.getAttribute('content'))).toEqual(['#f4f1e6', '#f4f1e6']);
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light');
    document.head.innerHTML = '';
  });
});

describe('storedTheme', () => {
  it('reads the yoyo-theme cookie; no cookie, "system" or anything else is no choice', () => {
    expect(storedTheme('a=1; yoyo-theme=dark; b=2')).toBe('dark');
    expect(storedTheme('yoyo-theme=light')).toBe('light');
    expect(storedTheme('yoyo-theme=system')).toBeNull();
    expect(storedTheme('not-yoyo-theme=dark')).toBeNull();
    expect(storedTheme('')).toBeNull();
  });
});

describe('themeOnScreen', () => {
  it('is the pinned theme, else the OS theme', () => {
    expect(themeOnScreen()).toBe('light'); // the matchMedia stub: not dark
    setThemeAttribute('dark');
    expect(themeOnScreen()).toBe('dark');
  });
});

describe('applyThemeInstantly', () => {
  it('turns every CSS transition off while the theme lands, then back on two frames later', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    const html = document.documentElement;
    let during: boolean | null = null;
    applyThemeInstantly(() => {
      html.dataset['theme'] = 'dark';
      during = html.hasAttribute('data-theme-instant');
    });
    expect(during).toBe(true);
    expect(html.dataset['theme']).toBe('dark');
    frames.splice(0).forEach((cb) => cb(0));
    expect(html.hasAttribute('data-theme-instant')).toBe(true);
    frames.splice(0).forEach((cb) => cb(0));
    expect(html.hasAttribute('data-theme-instant')).toBe(false);
  });
});

describe('switchTheme', () => {
  it('without animation applies at once and starts no view transition', () => {
    const start = vi.fn();
    Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true });
    const apply = vi.fn();
    switchTheme(apply, { x: 0, y: 0 }, false);
    expect(apply).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
    Reflect.deleteProperty(document, 'startViewTransition');
  });

  it('with animation grows a 450 ms circle from the origin to the farthest corner', async () => {
    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 600);
    const animate = vi.fn();
    document.documentElement.animate = animate;
    const start = vi.fn((update: () => void) => {
      update();
      return { ready: Promise.resolve() };
    });
    Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true });
    const apply = vi.fn();

    switchTheme(apply, { x: 100, y: 50 }, true);
    await Promise.resolve();
    await Promise.resolve();

    expect(start).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledOnce();
    const [keyframes, options] = animate.mock.calls[0]!;
    const radius = Math.hypot(900, 550);
    expect(keyframes.clipPath).toEqual([`circle(0px at 100px 50px)`, `circle(${radius}px at 100px 50px)`]);
    expect(options).toMatchObject({ duration: 450, pseudoElement: '::view-transition-new(root)' });
    Reflect.deleteProperty(document, 'startViewTransition');
  });
});
