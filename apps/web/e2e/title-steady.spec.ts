import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor, uniqueEmail } from './support/accounts';

/**
 * The page never goes without a <title> while the person moves through the site: the tab would show the
 * bare address and a screen reader would have no page name. Checked right after every change of the document,
 * before the next paint, so a gap of a millisecond counts as well.
 */
async function watchTitle(page: Page) {
  await page.addInitScript(() => {
    const seen = window as unknown as { __noTitle: string[]; __hadTitle?: boolean };
    seen.__noTitle = [];
    new MutationObserver(() =>
      // After the page's own observers of the same change.
      queueMicrotask(() => {
        if (document.title) seen.__hadTitle = true;
        else if (seen.__hadTitle) seen.__noTitle.push(location.pathname + location.search);
      }),
    ).observe(document, { childList: true, subtree: true, characterData: true });
  });
}
const gaps = (page: Page) => page.evaluate(() => (window as unknown as { __noTitle: string[] }).__noTitle);

test('moving between pages: always one title, and it ends as the page’s own', async ({ page }) => {
  await watchTitle(page);
  await page.goto('/faq');
  await page.waitForLoadState('networkidle');
  for (const [path, title] of [
    ['/how-it-works', /^How Yoyo works/],
    ['/terms', /^Terms of service/],
    ['/privacy', /^Privacy policy/],
    ['/faq', /^Questions about/],
  ] as const) {
    await page.locator(`footer a[href="${path}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page).toHaveTitle(title);
    await expect(page.locator('head title')).toHaveCount(1);
  }
  expect(await gaps(page)).toEqual([]);
});

test('the sign-in steps: always a title', async ({ page, context }) => {
  await asOwnVisitor(context);
  await watchTitle(page);
  await page.goto('/login');
  await page.getByLabel(en.auth.fields.email).fill(uniqueEmail('title'));
  await page.getByRole('button', { name: en.auth.flow.email.submit }).click();
  await expect(page).toHaveURL(/[?&]step=code/);
  await expect(page.getByRole('heading', { level: 1, name: en.auth.flow.code.title })).toBeVisible();
  await expect(page).toHaveTitle(`${en.auth.flow.email.title} · Yoyo`);
  await expect(page.locator('head title')).toHaveCount(1);
  expect(await gaps(page)).toEqual([]);
});
