import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';

/**
 * Switching the language never changes the theme (owner, 2026-12-17: "sometimes the theme changes, and
 * sometimes the header changes colour too"). For every OS scheme × stored choice × signed in/out, from the header
 * menu (desktop) and the phone menu (390), EN → LV → RU → EN: after each switch `html[data-theme]`, the ground and
 * the header capsule are the theme the person had, and so is every frame sampled while the switch runs.
 */
const MESSAGES = { en, lv, ru } as const;
type Lang = keyof typeof MESSAGES;
const PREFIX: Record<Lang, string> = { en: '', lv: '/lv', ru: '/ru' };
const NAME: Record<Lang, string> = { en: 'English', lv: 'Latviešu', ru: 'Русский' };
const ROUND: [Lang, Lang][] = [
  ['en', 'lv'],
  ['lv', 'ru'],
  ['ru', 'en'],
];

type Theme = 'light' | 'dark';
const LOOK: Record<Theme, { ground: string; type: string }> = {
  light: { ground: 'rgb(244, 241, 230)', type: 'rgb(10, 11, 14)' },
  dark: { ground: 'rgb(11, 14, 25)', type: 'rgb(244, 241, 230)' },
};

type Sample = { theme: string | null; ground: string; capsule: string; capsuleType: string };
type Watch = { samples: Sample[] };

/** Samples the theme attribute, the ground and the header capsule's colours on every frame, from the first one. */
async function sampleEveryFrame(context: BrowserContext) {
  await context.addInitScript(() => {
    const w = window as unknown as { __themeWatch: Watch };
    w.__themeWatch = { samples: [] };
    const tick = () => {
      const capsule = document.querySelector('[data-header-capsule]');
      if (document.body && capsule) {
        const c = getComputedStyle(capsule);
        w.__themeWatch.samples.push({
          theme: document.documentElement.getAttribute('data-theme'),
          ground: getComputedStyle(document.body).backgroundColor,
          capsule: c.backgroundColor,
          capsuleType: c.color,
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function takeSamples(page: Page): Promise<Sample[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __themeWatch: Watch };
    const all = w.__themeWatch.samples;
    w.__themeWatch.samples = [];
    return all;
  });
}

async function now(page: Page): Promise<Sample> {
  return page.evaluate(() => {
    const c = getComputedStyle(document.querySelector('[data-header-capsule]')!);
    return {
      theme: document.documentElement.getAttribute('data-theme'),
      ground: getComputedStyle(document.body).backgroundColor,
      capsule: c.backgroundColor,
      capsuleType: c.color,
    };
  });
}

async function switchLanguage(page: Page, from: Lang, to: Lang, phone: boolean) {
  const header = page.locator('[data-site-header]');
  if (phone) {
    await header.getByRole('button', { name: MESSAGES[from].header.openMenu }).click();
    await page
      .getByRole('navigation', { name: MESSAGES[from].language.label })
      .getByRole('link', { name: `${NAME[to]}, ${to}` })
      .click();
  } else {
    await header.getByRole('button', { name: new RegExp(`^${MESSAGES[from].language.label}: `) }).click();
    await header.getByRole('menuitemradio', { name: NAME[to] }).click();
  }
  await expect(page).toHaveURL(new RegExp(`^[^?#]*//[^/]+${PREFIX[to]}/?$`));
  await expect(page.locator('html')).toHaveAttribute('lang', to);
}

for (const os of ['light', 'dark'] as const) {
  for (const stored of ['none', 'light', 'dark'] as const) {
    for (const signedIn of [false, true]) {
      for (const phone of [false, true]) {
        const expected: Theme = stored === 'none' ? os : stored;
        const name = `OS ${os}, stored ${stored}, ${signedIn ? 'signed in' : 'visitor'}, ${phone ? 'phone menu' : 'header menu'}`;
        test(`the theme stays ${expected} through EN → LV → RU → EN (${name})`, async ({ browser }) => {
          test.slow();
          const context = await browser.newContext({
            colorScheme: os,
            ...(phone
              ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
              : { viewport: { width: 1280, height: 800 } }),
          });
          if (stored !== 'none') {
            await context.addCookies([{ name: 'yoyo-theme', value: stored, domain: 'localhost', path: '/' }]);
          }
          await sampleEveryFrame(context);
          const page = await context.newPage();
          if (signedIn) {
            await asOwnVisitor(context);
            await registerByApi(page.request);
          }
          await page.goto('/');
          // Signed in, the profile and this browser agree on one theme first (SyncThemeWithProfile).
          if (signedIn) await page.waitForLoadState('networkidle');

          const want = {
            theme: stored === 'none' ? null : stored,
            ground: LOOK[expected].ground,
            capsule: LOOK[expected].ground,
            capsuleType: LOOK[expected].type,
          };
          await expect.poll(() => now(page)).toEqual(want);
          await takeSamples(page);

          for (const [from, to] of ROUND) {
            await switchLanguage(page, from, to, phone);
            // Let everything that runs after a switch (session, profile sync, transitions) settle.
            await page.waitForLoadState('networkidle');
            await page.waitForTimeout(600);
            expect(await now(page), `after ${from} → ${to}`).toEqual(want);
            const off = (await takeSamples(page)).filter(
              (s) =>
                s.theme !== want.theme ||
                s.ground !== want.ground ||
                s.capsule !== want.capsule ||
                s.capsuleType !== want.capsuleType,
            );
            expect(off, `frames off-theme during ${from} → ${to}`).toEqual([]);
          }
          await context.close();
        });
      }
    }
  }
}

/** What a theme looks like on screen; `theme` is the attribute (null = no choice, following the OS). */
const screenOf = (theme: Theme, attribute: Theme | null): Sample => ({
  theme: attribute,
  ground: LOOK[theme].ground,
  capsule: LOOK[theme].ground,
  capsuleType: LOOK[theme].type,
});

/** Switches the language from the header and expects every frame, during and after, to show `want`. */
async function expectSwitchKeeps(page: Page, from: Lang, to: Lang, want: Sample) {
  await takeSamples(page);
  await switchLanguage(page, from, to, false);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);
  expect(await now(page), `after ${from} → ${to}`).toEqual(want);
  const off = (await takeSamples(page)).filter((s) => JSON.stringify(s) !== JSON.stringify(want));
  expect(off, `frames off-theme during ${from} → ${to}`).toEqual([]);
}

/**
 * The `yoyo-theme` cookie belongs to the whole site, so a choice made in another tab (or, locally, on another
 * port of localhost) is the one the server renders on the next language switch. The tab follows such a choice
 * when it changes, not later in the middle of a language switch.
 */
test('a theme chosen in another tab is on screen here before the language is switched', async ({
  browser,
}) => {
  const context = await browser.newContext({ colorScheme: 'light', viewport: { width: 1280, height: 800 } });
  await sampleEveryFrame(context);
  const here = await context.newPage();
  await here.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  await other.locator('[data-site-header]').getByRole('button', { name: en.theme.toDark }).click();
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');

  await here.bringToFront();
  await expect.poll(() => now(here)).toEqual(screenOf('dark', 'dark'));
  await expectSwitchKeeps(here, 'en', 'lv', screenOf('dark', 'dark'));
  await context.close();
});

/**
 * Signed in, the profile's theme is put on screen once per page load (SyncThemeWithProfile). A language switch
 * mounts the layout afresh, but it is not a new page load: a theme saved to the profile from another device in
 * the meantime does not land half-way through the switch.
 */
test('a language switch does not apply a theme saved from another device', async ({ browser }) => {
  const laptop = await browser.newContext({ colorScheme: 'light', viewport: { width: 1280, height: 800 } });
  await asOwnVisitor(laptop);
  await sampleEveryFrame(laptop);
  const page = await laptop.newPage();
  await page.clock.install();
  const { email, password } = await registerByApi(page.request);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect.poll(() => now(page)).toEqual(screenOf('light', null));

  // The phone saves dark to the profile.
  const phone = await browser.newContext();
  await asOwnVisitor(phone);
  expect((await phone.request.post('/api/v1/auth/login', { data: { email, password } })).status()).toBe(200);
  expect((await phone.request.patch('/api/v1/me', { data: { theme: 'dark' } })).status()).toBe(200);
  await phone.close();

  // A minute later the laptop's session is stale (SessionProvider, staleTime 60 s): the next mount asks /me again.
  await page.clock.fastForward('01:05');
  await expectSwitchKeeps(page, 'en', 'lv', screenOf('light', null));
  await laptop.close();
});

/**
 * The browser bar takes the theme ground (`<meta name="theme-color">`, Safari's tab bar among them). It follows the
 * toggle at once, so a later language switch, which renders the meta tags anew, changes nothing there either.
 */
test('the browser bar colour follows the toggle, not the next language switch', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'light', viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto('/');
  const bar = () =>
    page.evaluate(() => ({
      themeColor: [...document.querySelectorAll('meta[name="theme-color"]')]
        .map((m) =>
          m.getAttribute('media')
            ? matchMedia(m.getAttribute('media')!).matches
              ? m.getAttribute('content')
              : null
            : m.getAttribute('content'),
        )
        .filter(Boolean),
      colorScheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute('content'),
    }));
  expect(await bar()).toEqual({ themeColor: ['#f4f1e6'], colorScheme: 'light dark' });

  await page.locator('[data-site-header]').getByRole('button', { name: en.theme.toDark }).click();
  await expect.poll(bar).toEqual({ themeColor: ['#0b0e19'], colorScheme: 'dark' });

  await switchLanguage(page, 'en', 'lv', false);
  await expect.poll(bar).toEqual({ themeColor: ['#0b0e19'], colorScheme: 'dark' });
  await context.close();
});
