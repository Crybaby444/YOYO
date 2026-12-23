import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { administrator, person, publishedListing, returnedDealByApi, topUpByApi } from './support/deals';
import { animationsDone } from './support/layout';

/**
 * Two themes, one ground each (owner, 2026-12-14): the colour contrast of the main screens
 * (home, catalog, listing, deal, wallet) in the light and the dark theme, on a computer and a phone, with axe's
 * color-contrast rule alone, so any failing pair is named. Zero violations. (theme-axe.spec.ts runs all of axe's
 * rules on every kind of page.)
 */
test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

async function contrast(page: Page, what: string) {
  await page.waitForLoadState('networkidle');
  await animationsDone(page);
  const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  const found = violations.flatMap((v) =>
    v.nodes.map((n) => `${what}: ${n.target.join(' ')} — ${n.any[0]?.message ?? v.help}`),
  );
  expect.soft(found).toEqual([]);
}

test('home, catalog, listing, deal and wallet pass colour contrast, light and dark, at 1440 and 390', async ({
  browser,
  baseURL,
}) => {
  const admin = await administrator(browser, baseURL);
  const owner = await person(browser, baseURL, 'Andris Kalniņš');
  const renter = await person(browser, baseURL, 'Anna Bērziņa');
  const listingId = await publishedListing(owner.page, admin, `Camping stove ${Date.now()}`);
  const dealId = await returnedDealByApi(renter.page.request, owner.page.request, listingId);
  await topUpByApi(renter.page.request, 1_000);

  const page = renter.page;
  const screens = [
    { path: '/', ready: 'main' },
    { path: '/c', ready: 'main h1' },
    { path: `/listings/${listingId}`, ready: '[data-booking-panel]' },
    { path: `/bookings/${dealId}`, ready: '[data-deal]' },
    { path: '/wallet', ready: '[data-ledger]' },
  ];
  for (const theme of ['light', 'dark'] as const) {
    // The choice as the toggle keeps it: the cookie, and the profile of a signed-in person (which wins).
    await renter.context.addCookies([{ name: 'yoyo-theme', value: theme, url: baseURL! }]);
    expect((await page.request.patch('/api/v1/me', { data: { theme } })).ok()).toBe(true);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const screen of screens) {
        await page.goto(screen.path);
        await expect(page.locator(screen.ready).first()).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await contrast(page, `${screen.path} ${theme} at ${width}px`);
      }
    }
  }
});
