import { expect, test } from '@playwright/test';

/*
 * What is Yoyo is merged into the home (owner, 2026-12-18): the side tab, the phone's pill and the footer's
 * link to it are gone at every size, in every language, and nothing on the site points at the old address.
 */
const SIZES = [
  [320, 568],
  [390, 844],
  [640, 800],
  [1440, 900],
] as const;

for (const prefix of ['', '/lv', '/ru'] as const) {
  test(`${prefix || '/'}: no tab, pill or link to What is Yoyo at any size`, async ({ page }) => {
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.goto(`${prefix}/`);
      await expect(page.locator('[data-about-tab]')).toHaveCount(0);
      await expect(page.locator('a[href*="what-is-yoyo"]')).toHaveCount(0);
      await expect(page.locator('[data-site-footer]')).toBeAttached();
    }
  });
}

test('the service pages and the catalog do not point at What is Yoyo either', async ({ page }) => {
  for (const path of ['/how-it-works', '/faq', '/c', '/search']) {
    await page.goto(path);
    await expect(page.locator('a[href*="what-is-yoyo"]'), path).toHaveCount(0);
  }
});
