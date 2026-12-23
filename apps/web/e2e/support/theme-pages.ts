import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { asOwnVisitor } from './accounts';
import { administrator, person, publishedListing, returnedDealByApi, topUpByApi } from './deals';

/**
 * The pages of the theme proof pass: every kind of screen a person meets, read in the light
 * and in the dark theme. `who` says whose browser opens it: a visitor (login, register), the renter (their own
 * deal, wallet, settings, profile, saved items, messages, notifications) or anyone (public pages).
 */
export type ThemePage = { name: string; path: string; ready: string; who: 'visitor' | 'renter' };

export type Theme = 'light' | 'dark';
export const THEMES: Theme[] = ['light', 'dark'];

export type ThemeWorld = {
  pages: ThemePage[];
  renter: { context: BrowserContext; page: Page };
  listingId: string;
  dealId: string;
};

/**
 * Real data for the pages, made through the API: an owner lists an approved item, a renter rents and returns
 * it (a deal with notifications and its conversation), writes one message, saves the item and tops up.
 */
export async function themeWorld(browser: Browser, baseURL: string | undefined): Promise<ThemeWorld> {
  const admin = await administrator(browser, baseURL);
  const owner = await person(browser, baseURL, 'Andris Kalniņš');
  const renter = await person(browser, baseURL, 'Anna Bērziņa');
  const listingId = await publishedListing(owner.page, admin, `Camping stove ${Date.now()}`);
  const dealId = await returnedDealByApi(renter.page.request, owner.page.request, listingId);
  await topUpByApi(renter.page.request, 1_000);

  const chat = await renter.page.request.post(`/api/v1/listings/${listingId}/conversation`);
  expect(chat.status(), await chat.text()).toBe(200);
  const { conversation } = (await chat.json()) as { conversation: { id: string } };
  const line = await renter.page.request.post(`/api/v1/conversations/${conversation.id}/messages`, {
    data: { text: 'Hi! Is the stove still clean after the trip?' },
  });
  expect(line.ok(), await line.text()).toBe(true);
  const saved = await renter.page.request.put(`/api/v1/me/favorites/${listingId}`);
  expect(saved.ok(), await saved.text()).toBe(true);

  const idOf = async (p: Page) =>
    ((await (await p.request.get('/api/v1/me')).json()) as { user: { id: string } }).user.id;
  const renterId = await idOf(renter.page);
  const ownerId = await idOf(owner.page);
  await owner.context.close();

  const pages: ThemePage[] = [
    { name: 'home', path: '/', ready: 'main h1', who: 'visitor' },
    { name: 'catalog', path: '/c', ready: 'main h1', who: 'visitor' },
    { name: 'category', path: '/c/tools', ready: 'main h1', who: 'visitor' },
    { name: 'listing', path: `/listings/${listingId}`, ready: '[data-booking-panel]', who: 'renter' },
    { name: 'search', path: '/search?q=stove', ready: 'main h1', who: 'visitor' },
    { name: 'deal', path: `/bookings/${dealId}`, ready: '[data-deal]', who: 'renter' },
    { name: 'wallet', path: '/wallet', ready: '[data-ledger]', who: 'renter' },
    { name: 'settings', path: '/settings', ready: 'main h1', who: 'renter' },
    { name: 'settings-profile', path: '/settings/profile', ready: 'main h1', who: 'renter' },
    { name: 'settings-account', path: '/settings/account', ready: 'main h1', who: 'renter' },
    { name: 'settings-security', path: '/settings/security', ready: 'main h1', who: 'renter' },
    { name: 'settings-notifications', path: '/settings/notifications', ready: 'main h1', who: 'renter' },
    { name: 'profile-own', path: `/u/${renterId}`, ready: 'main h1', who: 'renter' },
    { name: 'profile-public', path: `/u/${ownerId}`, ready: 'main h1', who: 'renter' },
    { name: 'saved', path: '/saved', ready: 'main h1', who: 'renter' },
    { name: 'messages', path: '/messages', ready: 'main h1', who: 'renter' },
    { name: 'conversation', path: `/messages/${conversation.id}`, ready: 'main textarea', who: 'renter' },
    { name: 'notifications', path: '/notifications', ready: 'main h1', who: 'renter' },
    { name: 'login', path: '/login', ready: 'main h1', who: 'visitor' },
    { name: 'register', path: '/register/password', ready: 'main h1', who: 'visitor' },
    { name: 'faq', path: '/faq', ready: 'main h1', who: 'visitor' },
    { name: 'terms', path: '/terms', ready: 'main h1', who: 'visitor' },
    { name: 'privacy', path: '/privacy', ready: 'main h1', who: 'visitor' },
    { name: 'cookies', path: '/cookies', ready: 'main h1', who: 'visitor' },
    { name: 'how-it-works', path: '/how-it-works', ready: 'main h1', who: 'visitor' },
  ];
  return { pages, renter, listingId, dealId };
}

/** A visitor's browser (no account) with the theme chosen. */
export async function visitorContext(browser: Browser, baseURL: string | undefined, theme: Theme) {
  const context = await browser.newContext({ baseURL });
  await asOwnVisitor(context);
  await setTheme(context, baseURL, theme);
  return context;
}

/**
 * The chosen theme, as the toggle stores it: the server renders `<html data-theme>` from this cookie. A signed-in
 * person's choice is in their profile too (the toggle saves it there, and the profile wins on the next page:
 * SyncThemeWithProfile), so for them it is saved there as well.
 */
export async function setTheme(
  context: BrowserContext,
  baseURL: string | undefined,
  theme: Theme,
  signedIn = false,
) {
  await context.addCookies([{ name: 'yoyo-theme', value: theme, url: baseURL! }]);
  if (signedIn) {
    const res = await context.request.patch('/api/v1/me', { data: { theme } });
    expect(res.ok(), await res.text()).toBe(true);
  }
}

/** Opens a page and waits until it is drawn: its own marker, the network quiet, fonts and animations done. */
export async function openSettled(page: Page, target: ThemePage) {
  await page.goto(target.path);
  await expect(page.locator(target.ready).first()).toBeVisible({ timeout: 15_000 });
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await settleAnimations(page);
}

/** Waits for running CSS/Web animations (entrances) so a check reads the resting page, not a frame of a fade. */
export async function settleAnimations(page: Page) {
  await page.evaluate(async () => {
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.race([
      Promise.all(finite.map((a) => a.finished.catch(() => null))),
      new Promise((r) => setTimeout(r, 3_000)),
    ]);
  });
}

/** An open state the sweep and the checks look at: what opens it, at which widths, signed in as the renter. */
export type OpenState = { name: string; widths: number[]; open: (page: Page) => Promise<void> };

export const SIZE: Record<number, { width: number; height: number }> = {
  1440: { width: 1440, height: 900 },
  390: { width: 390, height: 844 },
  320: { width: 320, height: 640 },
};

/** The account menu (computer), the phone menu, a dialog, a select's list and a toast. */
export function openStates(world: ThemeWorld): OpenState[] {
  const own = world.pages.find((p) => p.name === 'profile-own')!.path;
  return [
    {
      name: 'account-menu',
      widths: [1440],
      open: async (page) => {
        await page.goto('/settings/account');
        await page.getByRole('button', { name: /^Account menu/ }).click();
        await expect(page.getByRole('menu')).toBeVisible();
      },
    },
    {
      name: 'phone-menu',
      widths: [390],
      open: async (page) => {
        await page.goto('/');
        await page.getByRole('button', { name: /^Open the menu/ }).click();
        await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
      },
    },
    {
      name: 'dialog',
      widths: [1440, 390],
      open: async (page) => {
        await page.goto('/settings/account');
        await page.getByRole('button', { name: 'Delete account' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
      },
    },
    {
      name: 'select-list',
      widths: [1440, 390],
      open: async (page) => {
        await page.goto('/settings/account');
        await page.getByRole('main').getByRole('combobox').first().click();
        await expect(page.getByRole('listbox')).toBeVisible();
        // Every option can be reached by the pointer: no card around the field cuts the list off.
        await settleAnimations(page);
        for (const option of await page.getByRole('option').all()) {
          const reachable = await option.evaluate((el) => {
            const box = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
          });
          expect(reachable, `${await option.textContent()} can be pointed at`).toBe(true);
        }
      },
    },
    {
      name: 'toast',
      widths: [1440, 390],
      open: async (page) => {
        // The share button copies the link (no share sheet on a computer) and the toast says so.
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto(own);
        await expect(page.locator('main h1')).toBeVisible();
        await page
          .getByRole('main')
          .getByRole('button', { name: /^Share/ })
          .first()
          .click();
        await expect(page.getByRole('status').filter({ hasText: /\S/ }).first()).toBeVisible();
      },
    },
  ];
}
