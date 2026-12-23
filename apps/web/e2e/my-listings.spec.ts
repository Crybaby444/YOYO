import { expect, test } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { createListingByApi, readyListingByApi, submitByApi } from './support/listings';

const m = en.myListings;

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

test('a visitor is sent to sign in first', async ({ page }) => {
  await page.goto('/dashboard/lending');
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Flending$/);
});

test('a new owner is invited to lend the first item', async ({ page }) => {
  await registerByApi(page.request);
  await page.goto('/dashboard/lending');
  await expect(page.getByRole('heading', { name: m.emptyTitle })).toBeVisible();
});

test('a draft shows up, marked, and can be deleted for good', async ({ page }) => {
  await registerByApi(page.request);
  await createListingByApi(page.request, { title: 'Garden ladder' });
  await page.goto('/dashboard/lending');
  const card = page.getByRole('article').filter({ hasText: 'Garden ladder' });
  await expect(card.getByText(en.listingStatus.DRAFT)).toBeVisible();
  await expect(page).toHaveURL(/\/u\/[^/?]+\?tab=items$/);

  // Hide and Delete live in the card's "…" menu.
  await card.getByRole('button', { name: en.myListings.more.replace('{title}', 'Garden ladder') }).click();
  await page.getByRole('menuitem', { name: en.listingActions.delete }).click();
  const dialog = page.getByRole('dialog', { name: en.listingActions.deleteTitle });
  await expect(dialog).toContainText(en.listingActions.deleteDraft);
  await dialog.getByRole('button', { name: en.listingActions.deleteConfirm }).click();
  await expect(page.getByRole('heading', { name: m.emptyTitle })).toBeVisible();
});

test('a published listing can be hidden and shown again', async ({ page, browser, baseURL }) => {
  await registerByApi(page.request);
  const listing = await readyListingByApi(page.request, 'Kayak for two people');
  // Published by its owner, live at once: no administrator in between (owner, 2026-12-18).
  await submitByApi(page.request, listing.id);

  await page.goto('/dashboard/lending');
  // Your items on your profile: a live one looks as the public sees it, a not-live one is marked on its photo.
  const card = page.getByRole('article').filter({ hasText: 'Kayak for two people' });
  await expect(card).toHaveAttribute('data-status', 'PUBLISHED');
  await expect(card.getByText(en.listingStatus.HIDDEN)).toHaveCount(0);
  await card
    .getByRole('button', { name: en.myListings.more.replace('{title}', 'Kayak for two people') })
    .click();
  await page.getByRole('menuitem', { name: en.listingActions.hide }).click();
  await expect(card.getByText(en.listingStatus.HIDDEN)).toBeVisible();

  // One list with statuses (owner, 2026-11-16): the hidden item stays in it, shown again from the same menu.
  await card
    .getByRole('button', { name: en.myListings.more.replace('{title}', 'Kayak for two people') })
    .click();
  await page.getByRole('menuitem', { name: en.listingActions.unhide }).click();
  await expect(card).toHaveAttribute('data-status', 'PUBLISHED');
  await expect(card.getByText(en.listingStatus.HIDDEN)).toHaveCount(0);

  // A visitor never sees a hidden item of yours.
  await card
    .getByRole('button', { name: en.myListings.more.replace('{title}', 'Kayak for two people') })
    .click();
  await page.getByRole('menuitem', { name: en.listingActions.hide }).click();
  await expect(card.getByText(en.listingStatus.HIDDEN)).toBeVisible();
  const profile = page.url();
  const guest = await browser.newContext({ baseURL });
  await asOwnVisitor(guest);
  const guestPage = await guest.newPage();
  await guestPage.goto(profile.replace(/\?.*$/, ''));
  await expect(guestPage.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(guestPage.getByText('Kayak for two people')).toHaveCount(0);
  await expect(guestPage.locator('[data-status-filter]')).toHaveCount(0);
  await guest.close();
});

test('the old favourites and following addresses lead to the Saved page, which asks a visitor to sign in', async ({
  page,
}) => {
  await page.goto('/dashboard/favorites');
  await expect(page).toHaveURL(/\/login\?next=%2Fsaved/);
  await registerByApi(page.request);
  await page.goto('/dashboard/following');
  await expect(page).toHaveURL(/\/saved\?tab=people$/);
  await expect(page.getByRole('tab', { name: en.saved.people, selected: true })).toBeVisible();
  await page.goto('/u/me?tab=favorites');
  await expect(page).toHaveURL(/\/saved\?tab=items$/);
  await expect(page.getByRole('heading', { name: en.saved.noItemsTitle })).toBeVisible();
  await page.goto('/lv/u/someone?tab=following');
  await expect(page).toHaveURL(/\/lv\/saved\?tab=people$/);
});

test('your own profile: a slim first-steps row that opens the list, no Favourites or Following tab', async ({
  page,
}) => {
  await registerByApi(page.request);
  await page.goto('/dashboard/lending');
  await expect(page).toHaveURL(/\/u\/[^/?]+\?tab=items$/);
  const strip = page.locator('[data-first-steps]');
  await expect(strip).toBeVisible();
  expect((await strip.boundingBox())!.height).toBeLessThan(100);
  await strip.click();
  await expect(page.getByRole('dialog', { name: en.firstSteps.title })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveText([/^My items/, /^Shops/, /^Reviews/]);
});

test('your own header is the one others see plus Edit profile: no request for words, one row of 44px actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await registerByApi(page.request);
  await page.goto('/dashboard/lending');
  await expect(page).toHaveURL(/\/u\/[^/?]+\?tab=items$/);
  const header = page.locator('[data-profile-header]');
  const row = header.locator('[data-profile-actions="own"]');
  const edit = row.getByRole('link', { name: en.profile.edit });
  const share = row.getByRole('button', { name: en.profile.share });
  await expect(edit).toBeVisible();
  await expect(share).toBeVisible();
  // Edit profile is the only way to the settings in the header: no "add a few words" link.
  await expect(header.locator('a[href$="/settings/profile"]')).toHaveCount(1);
  const [e, s] = [(await edit.boundingBox())!, (await share.boundingBox())!];
  for (const box of [e, s]) expect(box.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(e.y + e.height / 2 - (s.y + s.height / 2))).toBeLessThan(1);
  expect(s.x).toBeGreaterThan(e.x + e.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
