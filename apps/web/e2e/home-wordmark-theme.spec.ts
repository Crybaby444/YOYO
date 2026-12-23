import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { animationsDone, fontsReady } from './support/layout';

/**
 * The home's first screen and What is Yoyo's blocks in both themes (owner, 2026-12-14: one ground per
 * theme): the YOYO wordmark (alone on it) in the theme's ink — night on cream in light, cream on night in dark —
 * near you and the fee on the one ground, colour contrast clean. The wordmark is text in the theme's own
 * colours, so it follows a theme switch on the open page with no script.
 */
const THEMES = {
  light: { ground: 'rgb(244, 241, 230)', ink: 'rgb(10, 11, 14)' },
  dark: { ground: 'rgb(11, 14, 25)', ink: 'rgb(244, 241, 230)' },
} as const;

async function wordmark(page: Page) {
  return page.evaluate(() => ({
    word: getComputedStyle(document.querySelector('[data-hero-wordmark]')!).color,
    ground: getComputedStyle(document.body).backgroundColor,
  }));
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme: theme });

    for (const prefix of ['', '/lv', '/ru'] as const)
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ] as const)
        test(`${prefix || '/'} at ${width}px: the wordmark in ink on the ground, the blocks on the one ground, contrast clean`, async ({
          page,
        }) => {
          await page.setViewportSize({ width, height });
          await page.goto(`${prefix}/`);
          await page.waitForLoadState('networkidle');
          await fontsReady(page);
          const { ground, ink } = THEMES[theme];
          expect(await wordmark(page)).toEqual({ word: ink, ground });
          for (const id of ['hero', 'near', 'fee']) {
            const block = page.locator(`[data-home-slide="${id}"]`);
            await block.scrollIntoViewIfNeeded();
            expect(await block.evaluate((el) => getComputedStyle(el).backgroundColor), id).toMatch(
              new RegExp(`^(${ground.replace(/[()]/g, '\\$&')}|rgba\\(0, 0, 0, 0\\))$`),
            );
          }
          await animationsDone(page);
          const { violations } = await new AxeBuilder({ page })
            .include('[data-home-slide="hero"]')
            .include('[data-home-slide="near"]')
            .include('[data-home-slide="fee"]')
            .withRules(['color-contrast'])
            .analyze();
          expect(violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))).toEqual([]);
        });

    test('the wordmark follows a theme switch on the open page', async ({ page }) => {
      const other = theme === 'light' ? 'dark' : 'light';
      await page.goto('/');
      expect((await wordmark(page)).word).toBe(THEMES[theme].ink);
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), other);
      await expect
        .poll(() => wordmark(page))
        .toEqual({ word: THEMES[other].ink, ground: THEMES[other].ground });
    });
  });
}
