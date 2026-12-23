import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, registerByApi, signInWithForm } from './support/accounts';

/**
 * Two themes, one ground each (owner, 2026-12-14): the cream
 * paper #f4f1e6 with night type in light, #0b0e19 with #f4f1e6 type in dark.
 * - No choice (no cookie, or an old "system"): no `data-theme`, CSS `light-dark()` follows the OS from the
 *   first paint and live.
 * - One toggle (owner, 2026-12-15; header ≥ lg, phone menu < lg, Settings → Account) flips the theme on
 *   screen, so the first press always changes something. It writes the `yoyo-theme` cookie (light|dark)
 *   and the server renders `<html data-theme>` from it, so the first byte of HTML already has the theme.
 * - Signed in, the choice is saved to the profile and a fresh browser gets it on sign-in.
 */
const LIGHT = { ground: 'rgb(244, 241, 230)', type: 'rgb(10, 11, 14)' };
const DARK = { ground: 'rgb(11, 14, 25)', type: 'rgb(244, 241, 230)' };
const BAR = { light: '#f4f1e6', dark: '#0b0e19' };
const MESSAGES = { en, lv, ru } as const;

async function colours(page: Page) {
  return page.evaluate(() => {
    const body = getComputedStyle(document.body);
    return { ground: body.backgroundColor, type: body.color };
  });
}

/** The page's grounds: html, body, header, main and footer all paint the one ground (or nothing). */
async function grounds(page: Page) {
  return page.evaluate(() =>
    [
      document.documentElement,
      document.body,
      document.querySelector('[data-site-header]'),
      document.querySelector('main'),
      document.querySelector('[data-site-footer]'),
    ]
      .filter((el): el is Element => el !== null)
      .map((el) => getComputedStyle(el).backgroundColor)
      .filter((bg) => bg !== 'rgba(0, 0, 0, 0)'),
  );
}

/** Cookies belong to the host, not the port: any local site port the run uses gets them. */
async function setThemeCookie(context: BrowserContext, theme: 'light' | 'dark' | 'system') {
  await context.addCookies([{ name: 'yoyo-theme', value: theme, domain: 'localhost', path: '/' }]);
}

async function themeCookie(context: BrowserContext) {
  return (await context.cookies()).find((c) => c.name === 'yoyo-theme')?.value;
}

/** Counts the view transitions started from now on (the circle reveal is one). */
async function countViewTransitions(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { viewTransitions: number };
    w.viewTransitions = 0;
    const original = document.startViewTransition?.bind(document);
    if (!original) return;
    document.startViewTransition = ((...args: Parameters<typeof original>) => {
      w.viewTransitions += 1;
      return original(...args);
    }) as typeof document.startViewTransition;
  });
}
const viewTransitions = (page: Page) =>
  page.evaluate(() => (window as unknown as { viewTransitions: number }).viewTransitions);

type Lang = keyof typeof MESSAGES;
const toggleName = (lang: Lang) =>
  new RegExp(`^(${MESSAGES[lang].theme.toDark}|${MESSAGES[lang].theme.toLight})$`);

/** The header's toggle (computer widths). */
const headerToggle = (page: Page, lang: Lang = 'en') =>
  page.locator('[data-site-header]').getByRole('button', { name: toggleName(lang) });

/** Which glyph of the toggle's icon is drawn (CSS `light-dark()` picks it; the other is transparent). */
async function glyphShown(toggle: Locator) {
  return toggle.evaluate((button) => {
    const drawn = (glyph: string) =>
      getComputedStyle(button.querySelector(`[data-glyph="${glyph}"]`)!).stroke !== 'rgba(0, 0, 0, 0)';
    return drawn('moon') && !drawn('sun') ? 'moon' : drawn('sun') && !drawn('moon') ? 'sun' : 'both or none';
  });
}

test.describe('following the device (no choice)', () => {
  test.describe('a light OS', () => {
    test.use({ colorScheme: 'light' });

    test('gets the cream ground and night type from the first paint', async ({ page }) => {
      await page.goto('/faq', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
      expect(await colours(page)).toEqual(LIGHT);
      expect(new Set(await grounds(page))).toEqual(new Set([LIGHT.ground]));
    });

    test('a data-theme="dark" set on <html> wins over the OS', async ({ page }) => {
      await page.goto('/faq');
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      expect(await colours(page)).toEqual(DARK);
    });
  });

  test.describe('a dark OS', () => {
    test.use({ colorScheme: 'dark' });

    test('gets the dark ground and light type from the first paint', async ({ page }) => {
      await page.goto('/faq', { waitUntil: 'domcontentloaded' });
      expect(await colours(page)).toEqual(DARK);
      expect(new Set(await grounds(page))).toEqual(new Set([DARK.ground]));
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(
        'light dark',
      );
    });
  });

  test('the browser bar has the light/dark pair and color-scheme "light dark"', async ({ page }) => {
    await page.goto('/faq');
    const bars = page.locator('meta[name="theme-color"]');
    await expect(bars).toHaveCount(2);
    await expect(bars.and(page.locator('[media="(prefers-color-scheme: light)"]'))).toHaveAttribute(
      'content',
      BAR.light,
    );
    await expect(bars.and(page.locator('[media="(prefers-color-scheme: dark)"]'))).toHaveAttribute(
      'content',
      BAR.dark,
    );
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark');
  });
});

test.describe('no flash: the first paint already has the final colour', () => {
  const cases = [
    { os: 'dark', cookie: null, want: DARK, bar: null },
    { os: 'light', cookie: 'dark', want: DARK, bar: BAR.dark },
    { os: 'dark', cookie: 'light', want: LIGHT, bar: BAR.light },
  ] as const;

  for (const { os, cookie, want, bar } of cases) {
    test(`${os} OS, ${cookie ? `${cookie} cookie` : 'no cookie'}`, async ({ browser }) => {
      const context = await browser.newContext({ colorScheme: os });
      if (cookie) await setThemeCookie(context, cookie);
      const page = await context.newPage();
      // Sampled at DOMContentLoaded: the colour comes from the server HTML and CSS, no theme script exists.
      await page.goto('/faq', { waitUntil: 'domcontentloaded' });
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(want.ground);
      await page.waitForLoadState('load');
      expect(await colours(page)).toEqual(want);
      if (bar) {
        await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', bar);
        await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', cookie!);
      }
      await context.close();
    });
  }

  test('the theme is in the server HTML: with JavaScript off, a dark cookie gives a dark page', async ({
    browser,
  }) => {
    const context = await browser.newContext({ colorScheme: 'light', javaScriptEnabled: false });
    await setThemeCookie(context, 'dark');
    const page = await context.newPage();
    const response = await page.goto('/faq');
    expect(await response!.text()).toMatch(/<html[^>]*data-theme="dark"/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await colours(page)).toEqual(DARK);
    await context.close();
  });
});

test.describe('the header toggle (computer)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.describe('a light OS, no choice', () => {
    test.use({ colorScheme: 'light' });

    test('one button, named "Switch to dark theme" with a moon; a press goes dark and stores it', async ({
      page,
      context,
    }) => {
      await page.goto('/faq');
      const toggle = headerToggle(page);
      await expect(toggle).toHaveAccessibleName(en.theme.toDark);
      expect(await glyphShown(toggle)).toBe('moon');
      // In the preferences group with the country and the language; one in the whole page; none in the footer.
      await expect(page.locator('[data-preferences] [data-theme-toggle]')).toHaveCount(1);
      await expect(page.locator('[data-theme-toggle]:visible')).toHaveCount(1);
      await expect(page.locator('[data-site-footer] [data-theme-toggle]')).toHaveCount(0);
      // No three-way choice anywhere.
      await expect(page.getByRole('menuitemradio')).toHaveCount(0);
      await expect(page.getByRole('radio', { name: /system/i })).toHaveCount(0);

      await toggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      expect(await themeCookie(context)).toBe('dark');
      await expect.poll(() => colours(page)).toEqual(DARK);
      await expect(toggle).toHaveAccessibleName(en.theme.toLight);
      expect(await glyphShown(toggle)).toBe('sun');

      // Pressed again: back to light, stored as light (a choice now, no longer the OS).
      await toggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      expect(await themeCookie(context)).toBe('light');
      await expect.poll(() => colours(page)).toEqual(LIGHT);
    });

    test('the choice survives a reload and is in the server HTML, also with JavaScript off', async ({
      page,
      context,
      browser,
    }) => {
      await page.goto('/faq');
      await headerToggle(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      const response = await page.reload();
      expect(await response!.text()).toMatch(/<html[^>]*data-theme="dark"/);
      await expect(headerToggle(page)).toHaveAccessibleName(en.theme.toLight);

      // The same cookie in a browser without JavaScript: dark from the server, the icon already a sun.
      const noJs = await browser.newContext({
        colorScheme: 'light',
        javaScriptEnabled: false,
        viewport: { width: 1440, height: 900 },
      });
      await noJs.addCookies((await context.cookies()).filter((c) => c.name === 'yoyo-theme'));
      const p = await noJs.newPage();
      const html = await (await p.goto('/faq'))!.text();
      expect(html).toMatch(/<html[^>]*data-theme="dark"/);
      expect(await colours(p)).toEqual(DARK);
      expect(await glyphShown(p.locator('[data-preferences] [data-theme-toggle]'))).toBe('sun');
      await noJs.close();
    });

    test('follows the OS while there is no choice; after a press the choice wins', async ({ page }) => {
      await page.goto('/faq');
      const toggle = headerToggle(page);
      await expect(toggle).toHaveAccessibleName(en.theme.toDark);

      await page.emulateMedia({ colorScheme: 'dark' });
      await expect.poll(() => colours(page)).toEqual(DARK);
      await expect(toggle).toHaveAccessibleName(en.theme.toLight);
      expect(await glyphShown(toggle)).toBe('sun');
      await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);

      await toggle.click(); // what is on screen is dark: the press gives light
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      await expect.poll(() => colours(page)).toEqual(LIGHT);

      await page.emulateMedia({ colorScheme: 'light' });
      await page.emulateMedia({ colorScheme: 'dark' });
      expect(await colours(page)).toEqual(LIGHT); // the stored choice wins over the OS
      await expect(toggle).toHaveAccessibleName(en.theme.toDark);
    });

    test('keyboard: Tab reaches it, Enter and Space flip it, the focus stays', async ({ page }) => {
      await page.goto('/faq');
      const toggle = headerToggle(page);
      await toggle.focus();
      await expect(toggle).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(toggle).toBeFocused();
      await page.keyboard.press('Space');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveAccessibleName(en.theme.toDark);
    });

    test('the new theme grows as a circle from the button (a view transition)', async ({ page }) => {
      await page.goto('/faq');
      await countViewTransitions(page);
      await headerToggle(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      expect(await viewTransitions(page)).toBe(1);
    });

    test.describe('with reduced motion', () => {
      test.use({ contextOptions: { reducedMotion: 'reduce' } });

      test('there is no circle, the theme still switches', async ({ page }) => {
        await page.goto('/faq');
        await countViewTransitions(page);
        await headerToggle(page).click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        await expect.poll(() => colours(page)).toEqual(DARK);
        expect(await viewTransitions(page)).toBe(0);
      });
    });
  });

  test.describe('a dark OS, no choice', () => {
    test.use({ colorScheme: 'dark' });

    test('named "Switch to light theme" with a sun; the first press goes light (never a press that changes nothing)', async ({
      page,
      context,
    }) => {
      await page.goto('/faq');
      const toggle = headerToggle(page);
      await expect(toggle).toHaveAccessibleName(en.theme.toLight);
      expect(await glyphShown(toggle)).toBe('sun');
      await toggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      expect(await themeCookie(context)).toBe('light');
      await expect.poll(() => colours(page)).toEqual(LIGHT);
      await expect(toggle).toHaveAccessibleName(en.theme.toDark);
    });

    test('an old "system" cookie is no choice: the page follows the OS and the toggle flips from it', async ({
      page,
      context,
    }) => {
      await setThemeCookie(context, 'system'); // as an earlier version stored it
      const response = await page.goto('/faq');
      expect(await response!.text()).not.toMatch(/<html[^>]*data-theme=/);
      expect(await colours(page)).toEqual(DARK);
      await headerToggle(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      expect(await themeCookie(context)).toBe('light');
    });
  });

  for (const lang of ['lv', 'ru'] as const) {
    test(`${lang}: the toggle is named in that language, on a light and on a dark page`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(`/${lang}/faq`);
      const m = MESSAGES[lang].theme;
      const toggle = headerToggle(page, lang);
      await expect(toggle).toHaveAccessibleName(m.toDark);
      await expect(toggle).toHaveAttribute('title', m.toDark);
      await toggle.click();
      await expect(toggle).toHaveAccessibleName(m.toLight);
    });
  }
});

test.describe('the phone menu', () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });

  for (const lang of ['en', 'lv', 'ru'] as const) {
    test(`${lang}: "Theme: Dark" and the toggle in the bottom row; a press goes light`, async ({
      page,
      context,
    }) => {
      const m = MESSAGES[lang];
      await page.goto(lang === 'en' ? '/faq' : `/${lang}/faq`);
      // No theme control in the phone header bar or the footer: only inside the menu.
      await expect(headerToggle(page, lang).filter({ visible: true })).toHaveCount(0);
      await page.getByRole('button', { name: m.header.openMenu }).click();
      const menu = page.getByRole('dialog', { name: m.header.menu });
      const toggle = menu.getByRole('button', { name: toggleName(lang) });
      await expect(toggle).toHaveCount(1);
      await expect(toggle).toHaveAccessibleName(m.theme.toLight);
      await expect(menu.getByText(m.theme.current.replace('{name}', m.theme.dark))).toBeVisible();
      await expect(menu.getByRole('radio')).toHaveCount(0);

      await toggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      expect(await themeCookie(context)).toBe('light');
      await expect.poll(() => colours(page)).toEqual(LIGHT);
      await expect(menu.getByText(m.theme.current.replace('{name}', m.theme.light))).toBeVisible();
      await expect(toggle).toHaveAccessibleName(m.theme.toDark);
      // The keyboard flips it back.
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    });
  }
});

async function signInFresh(browser: Browser, email: string, password: string) {
  const context = await browser.newContext({ colorScheme: 'light', viewport: { width: 1440, height: 900 } });
  await asOwnVisitor(context);
  const page = await context.newPage();
  await page.goto('/login/password');
  await signInWithForm(page, email, password, en.auth.login.submit);
  await expect(page).not.toHaveURL(/\/login/);
  return { context, page };
}

test.describe('signed in', () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });

  test('Settings → Account shows "Theme: Light" and the toggle; the press is saved to the profile and a fresh browser gets it', async ({
    page,
    context,
    browser,
  }) => {
    await asOwnVisitor(context);
    const { email, password } = await registerByApi(page.request);
    await page.goto('/settings/account');
    const main = page.getByRole('main');
    await expect(main.getByText(en.theme.current.replace('{name}', en.theme.light))).toBeVisible();
    const toggle = main.getByRole('button', { name: en.theme.toDark });
    await expect(toggle).toHaveAccessibleDescription(en.settings.account.theme.hint);
    await expect(main.getByRole('radio', { name: /light|dark|system/i })).toHaveCount(0);

    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/v1/me') && r.request().method() === 'PATCH' && r.ok(),
    );
    await toggle.click();
    await expect(main.getByText(en.theme.current.replace('{name}', en.theme.dark))).toBeVisible();
    // The save answers with the profile as stored.
    expect((await (await saved).json()).user.theme).toBe('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const me = await (await page.request.get('/api/v1/me')).json();
    expect(me.user.theme).toBe('dark');

    // Another browser, light OS, no cookie: signing in applies the profile's theme.
    const fresh = await signInFresh(browser, email, password);
    await expect(fresh.page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect.poll(() => colours(fresh.page)).toEqual(DARK);
    expect(await themeCookie(fresh.context)).toBe('dark');
    await fresh.context.close();
  });

  test('a choice made before signing in is kept and saved when the profile has none', async ({
    page,
    context,
    browser,
  }) => {
    await asOwnVisitor(context);
    const { email, password } = await registerByApi(page.request);
    const fresh = await browser.newContext({ colorScheme: 'light', viewport: { width: 1440, height: 900 } });
    await asOwnVisitor(fresh);
    await setThemeCookie(fresh, 'dark');
    const p = await fresh.newPage();
    await p.goto('/login/password');
    await signInWithForm(p, email, password, en.auth.login.submit);
    await expect(p).not.toHaveURL(/\/login/);
    await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await themeCookie(fresh)).toBe('dark');
    // The profile (it said "system", the default) now holds this browser's choice.
    await expect.poll(async () => (await (await p.request.get('/api/v1/me')).json()).user.theme).toBe('dark');
    await fresh.close();
  });
});
