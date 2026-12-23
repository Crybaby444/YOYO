import { expect, test, type Locator, type Page } from '@playwright/test';
import { asOwnVisitor } from './support/accounts';
import { publishListing, uniqueWord } from './support/catalog';
import { serveBlankMapTiles } from './support/listings';

/**
 * A ring that exists in the styles but is cut off by a rounded frame is not seen by anybody (the listing's
 * photos and the catalog's map). So the place is pictured with the focus and without it, and the two must differ.
 */
async function ringIsSeen(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  await page.keyboard.press('Tab'); // from here on the browser shows the focus, as for a person on the keyboard
  await target.focus();
  const box = (await target.boundingBox())!;
  const clip = {
    x: Math.max(0, box.x - 8),
    y: Math.max(0, box.y - 8),
    width: box.width + 16,
    height: Math.min(box.height + 16, 600),
  };
  const shot = () => page.screenshot({ clip, animations: 'disabled' });
  const on = await shot();
  await target.evaluate((el) => (el as HTMLElement).blur());
  expect(on.equals(await shot())).toBe(false);
}

test.beforeEach(async ({ context, page }) => {
  await asOwnVisitor(context);
  await serveBlankMapTiles(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the focus is seen on a listing photo and on the map of the results', async ({ page, browser }) => {
  const word = uniqueWord('ring');
  const item = await publishListing(browser, { title: `Drill ${word}` });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/listings/${item.id}`);
    await page.waitForLoadState('networkidle');
    await ringIsSeen(page, page.locator('main ul > li > button:has(img)').first());
  }
  await page.goto(`/search?q=${word}`);
  const map = page.locator('[data-results-map-canvas]');
  await expect(map).toBeVisible();
  await page.waitForLoadState('networkidle');
  await ringIsSeen(page, map);
});
