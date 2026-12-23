import { expect, test, type Locator, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import deals from '../messages/deals/en.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { publishListing, uniqueWord } from './support/catalog';
import { animationsDone } from './support/layout';

/**
 * A dialog opens over the place a person is at. Placed in the page, it stood at the page's top: a button far down
 * threw the page there on a computer.
 */
const report = deals.report;
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

async function opensInPlace(page: Page, opener: Locator, title: string) {
  // The page is all there and still. Parts of the settings load late and push the button down, and a click on a
  // page that is still coming in makes Playwright scroll the button itself to try again.
  await expect(opener).toBeVisible();
  await page.waitForLoadState('networkidle');
  await animationsDone(page);
  await opener.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await scrollY(page);
  expect(before, 'the button is down the page').toBeGreaterThan(100);

  const dialog = page.getByRole('dialog', { name: title });
  // Some buttons act once the page knows who is signed in: click until the dialog opens.
  await expect(async () => {
    await opener.click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await animationsDone(page);
  expect(await scrollY(page), 'the page stays while the dialog is open').toBe(before);
  const box = (await dialog.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(height);
  // In the middle of the screen, both ways.
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(10);
  expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(2);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await scrollY(page), 'and after it closed').toBe(before);
}

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  test(`at ${size.width}: reporting an item from the foot of its page keeps the place`, async ({
    page,
    browser,
  }) => {
    const item = await publishListing(browser, { title: `Lamp ${uniqueWord('steady')}` });
    await registerByApi(page.request);
    await page.setViewportSize(size);
    await page.goto(`/listings/${item.id}-${item.slug}`);
    await opensInPlace(page, page.getByRole('button', { name: report.listing }), report.title);
  });
}

test('in a low window a dialog is read inside itself, and the page stays', async ({ page }) => {
  await registerByApi(page.request);
  await page.setViewportSize({ width: 1024, height: 360 });
  await page.goto('/settings/account');
  await opensInPlace(
    page,
    page.getByRole('button', { name: en.settings.security.delete.open }),
    en.settings.security.delete.title,
  );
});
