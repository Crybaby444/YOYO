import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { offences } from './support/one-ground';
import {
  openSettled,
  openStates,
  setTheme,
  settleAnimations,
  SIZE,
  themeWorld,
  THEMES,
  visitorContext,
  type ThemeWorld,
} from './support/theme-pages';

/**
 * Theme proof pass (criterion 1): axe with ALL its rules finds nothing — of any impact — on
 * every kind of page, in the light and in the dark theme, on a computer (1440) and a phone (390).
 * Every finding is listed by page, theme and width, so one run names all of them. The open states (account menu,
 * phone menu, a dialog, a select's list, a toast) are checked the same way, and by the one-ground walk too.
 */
const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

async function axeAll(page: Page, where: string): Promise<string[]> {
  // The map is OpenStreetMap's (Leaflet's own markup, third party), not ours.
  const { violations } = await new AxeBuilder({ page }).exclude('.leaflet-container').analyze();
  return violations.flatMap((v) =>
    v.nodes.map(
      (n) => `${where}: ${v.id} [${v.impact}] ${n.target.join(' ')} — ${n.failureSummary ?? v.help}`,
    ),
  );
}

let world: ThemeWorld;

test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  world = await themeWorld(browser, baseURL);
});

for (const theme of THEMES) {
  test(`axe, all rules: every page in the ${theme} theme at 1440 and 390`, async ({ browser, baseURL }) => {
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
        expect(await page.locator('html').getAttribute('data-theme')).toBe(theme);
        found.push(...(await axeAll(page, `${target.name} ${theme} ${size.width}`)));
      }
    }
    await visitor.close();
    expect(found).toEqual([]);
  });
}

for (const theme of THEMES) {
  test(`open states in the ${theme} theme: axe all rules and one ground`, async ({ baseURL }) => {
    test.setTimeout(300_000);
    await setTheme(world.renter.context, baseURL, theme, true);
    const page = world.renter.page;
    const found: string[] = [];
    for (const state of openStates(world)) {
      for (const width of state.widths) {
        await page.setViewportSize(SIZE[width]!);
        await state.open(page);
        await settleAnimations(page);
        const where = `${state.name} ${theme} ${width}`;
        found.push(...(await axeAll(page, where)));
        for (const o of await offences(page)) found.push(`${where}: ${o.what} ${o.colour} on ${o.where}`);
        await page.keyboard.press('Escape');
      }
    }
    expect(found).toEqual([]);
  });
}
