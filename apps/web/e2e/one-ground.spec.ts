import { expect, test } from '@playwright/test';
import { offences } from './support/one-ground';
import {
  openSettled,
  setTheme,
  themeWorld,
  THEMES,
  visitorContext,
  type ThemeWorld,
} from './support/theme-pages';

/**
 * The one-ground rule as a test (criterion 3; owner 2026-12-14: one ground per theme, never
 * two shades stacked). It walks every visible element of every page, and their ::before / ::after, in the light
 * and in the dark theme, at 1440 and 390, and reads the element's own background. A painted background may only
 * be:
 * - the ground (`--canvas`),
 * - the accent (`--accent`, the type colour) at full strength: the main button, a chosen pill, a badge,
 * - the type colour at ≤ 25 % (`ink/NN ≤ 25`): a track, a skeleton, a hairline-thin bar,
 * - the danger colour (`--danger`),
 * - a mark that carries nothing (a dot, a toggle's knob, a 3 px bar: both sides ≤ 48 px or one side ≤ 4 px) in the
 *   type colour at any strength or the quiet third colour (`--night-dim`): it is a mark, not a ground,
 * - a photo: an image, video or canvas, an element whose background is an image, or the map's tiles.
 * Anything else (a second paper, a grey panel, ink/45 as a fill, a stray white) fails with its page and selector.
 * No gradient is allowed either (flat: DESIGN.md).
 */
const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

let world: ThemeWorld;

test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  world = await themeWorld(browser, baseURL);
});

for (const theme of THEMES) {
  test(`one ground: every visible element in the ${theme} theme at 1440 and 390`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(600_000);
    await setTheme(world.renter.context, baseURL, theme, true);
    const visitor = await visitorContext(browser, baseURL, theme);
    const visitorPage = await visitor.newPage();
    const found: string[] = [];
    for (const size of WIDTHS) {
      for (const p of [visitorPage, world.renter.page]) await p.setViewportSize(size);
      for (const target of world.pages) {
        const page = target.who === 'visitor' ? visitorPage : world.renter.page;
        await openSettled(page, target);
        // The page's own ground is the theme's ground: the walk below compares everything else with it.
        const body = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        expect(body, `${target.name} ${theme}`).toBe(
          theme === 'light' ? 'rgb(244, 241, 230)' : 'rgb(11, 14, 25)',
        );
        for (const o of await offences(page)) {
          found.push(`${target.name} ${theme} ${size.width}: ${o.what} ${o.colour} on ${o.where}`);
        }
      }
    }
    await visitor.close();
    expect(found).toEqual([]);
  });
}

test('the walk catches a second ground: the old cream band, ink/45 as a fill, a gradient', async ({
  browser,
  baseURL,
}) => {
  const context = await visitorContext(browser, baseURL, 'light');
  const page = await context.newPage();
  await openSettled(page, { name: 'faq', path: '/faq', ready: 'main h1', who: 'visitor' });
  expect(await offences(page)).toEqual([]);
  await page.evaluate(() => {
    const add = (id: string, css: string) => {
      const el = document.createElement('section');
      el.id = id;
      el.textContent = 'A panel';
      el.style.cssText = `width:300px;height:80px;${css}`;
      document.querySelector('main')!.prepend(el);
    };
    add('band', 'background:#e9e4d4'); // the pre-theme "band": the owner's "two dark blues" in dark
    add('grey', 'background:color-mix(in srgb, var(--ink) 45%, transparent)');
    add('fade', 'background-image:linear-gradient(#fff, #000)');
  });
  const found = (await offences(page)).map((o) => `${o.what} ${o.where}`);
  expect(found).toEqual([
    expect.stringMatching(/^gradient section#fade/),
    expect.stringMatching(/^background section#grey/),
    expect.stringMatching(/^background section#band/),
  ]);
  await context.close();
});
