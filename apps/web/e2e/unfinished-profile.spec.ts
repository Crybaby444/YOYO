import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor, PASSWORD, registerByApi, uniqueEmail } from './support/accounts';
import { administrator, person, publishedListing, rigaDay } from './support/deals';
import { fontsReady } from './support/layout';
import { readyListingByApi, serveBlankMapTiles } from './support/listings';

/**
 * Somebody who has not said they are 18 or older nor agreed to the processing of their data: nothing
 * on the pages reminds them of it (owner, 2026-12-23: the strip under the header is gone). Renting
 * and lending ask at that moment, and bring them back to where they were.
 */

const notice = en.identityCheck.notice.profile;
const consents = en.settings.account.consents;

/** An account an administrator adds has neither tick, like a Google sign-up. Signed in on `page`. */
async function unfinishedAccount(page: Page, admin: APIRequestContext) {
  const email = uniqueEmail('unfinished');
  const made = await admin.post('/api/v1/admin/users', {
    data: { name: 'Gina Google', email, password: PASSWORD, locale: 'en' },
  });
  expect(made.status(), await made.text()).toBe(201);
  const signedIn = await page.request.post('/api/v1/auth/login', { data: { email, password: PASSWORD } });
  expect(signedIn.status(), await signedIn.text()).toBe(200);
  const { user } = (await (await page.request.get('/api/v1/me')).json()) as {
    user: { adultConfirmed: boolean; dataConsent: boolean };
  };
  expect(user).toMatchObject({ adultConfirmed: false, dataConsent: false });
}

/** Gives both ticks on the settings page the notice leads to. */
async function giveBothTicks(page: Page) {
  await expect(page).toHaveURL(/\/settings\/account\?next=/);
  const group = page.getByRole('region', { name: consents.title });
  await group.getByRole('checkbox', { name: en.identity.adult }).check();
  await group.getByRole('checkbox', { name: new RegExp(en.identity.dataConsent.slice(0, 20)) }).check();
  await group.getByRole('button', { name: consents.save }).click();
}

const mainTop = async (page: Page) => {
  await fontsReady(page);
  return page.evaluate(() => Math.round(document.querySelector('main')!.getBoundingClientRect().top));
};

/** Where the page starts before any script runs. */
async function firstPaintTop(browser: Browser, page: Page, path: string) {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    viewport: page.viewportSize(),
  });
  try {
    const still = await context.newPage();
    await still.goto(new URL(path, page.url()).href);
    return await mainTop(still);
  } finally {
    await context.close();
  }
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`no strip under the header at ${width}px, and the page starts where everybody's does`, async ({
    page,
    browser,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height });
    await asOwnVisitor(page.context());
    await unfinishedAccount(page, await administrator(browser, baseURL));

    const finished = await browser.newContext({ baseURL, viewport: { width, height } });
    await asOwnVisitor(finished);
    const other = await finished.newPage();
    await registerByApi(other.request);

    for (const path of ['/', '/c', '/faq', '/lv/faq', '/ru/faq']) {
      await page.goto(path);
      await other.goto(path);
      for (const p of [page, other]) await p.waitForLoadState('networkidle');
      await expect(page.locator('[data-profile-incomplete]')).toHaveCount(0);
      await expect(
        page.getByText(/^(Finish your profile|Pabeidziet profilu|Завершите профиль)/),
        path,
      ).toHaveCount(0);
      const top = await mainTop(page);
      expect(top, `${path}: the same as for a finished profile`).toBe(await mainTop(other));
      expect(top, `${path}: nothing moved after the first paint`).toBe(
        await firstPaintTop(browser, page, path),
      );
    }
    await finished.close();
  });
}

test('renting asks for the two ticks, then the item is back with the picked days', async ({
  page,
  browser,
  baseURL,
}) => {
  const admin = await administrator(browser, baseURL);
  const owner = await person(browser, baseURL, 'Andris Kalniņš');
  const listingId = await publishedListing(owner.page, admin, `Camping tent ${Date.now()}`);
  await asOwnVisitor(page.context());
  await serveBlankMapTiles(page);
  await unfinishedAccount(page, admin);

  // The API refuses a request sent around the page.
  const refused = await page.request.post('/api/v1/bookings', {
    headers: { 'Idempotency-Key': `e2e-unfinished-${Date.now()}` },
    data: { listingId, start: rigaDay(1), end: rigaDay(2) },
  });
  expect(refused.status()).toBe(409);
  expect(((await refused.json()) as { error: { code: string } }).error.code).toBe('PROFILE_INCOMPLETE');

  await page.goto(`/listings/${listingId}`);
  await page.locator('[data-open-calendar="from"]').click();
  await page.locator(`[data-date="${rigaDay(1)}"]`).click();
  await page.locator(`[data-date="${rigaDay(2)}"]`).click();
  const panel = page.locator('[data-booking-panel]');
  await expect(panel.locator('[data-range-status]')).toContainText('2 days');
  await expect(panel.getByText(notice.rent)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Send request' })).toHaveCount(0);
  await expect(panel.locator('[data-offer-open]')).toHaveCount(0);

  await panel.getByRole('link', { name: notice.button }).click();
  await giveBothTicks(page);

  await expect(page).toHaveURL(new RegExp(`/listings/${listingId}[^/]*\\?from=`));
  await expect(panel.locator('[data-range-status]')).toContainText('2 days');
  await panel.getByRole('button', { name: 'Send request' }).click();
  await expect(page).toHaveURL(/\/bookings\/[^/]+$/);
  await expect(page.locator('[data-deal][data-deal-status="REQUESTED"]')).toBeVisible();
});

test('publishing asks for the two ticks, then the same draft is back at its last step', async ({
  page,
  browser,
  baseURL,
}) => {
  await asOwnVisitor(page.context());
  await serveBlankMapTiles(page);
  await unfinishedAccount(page, await administrator(browser, baseURL));

  // The API refuses to publish a complete draft, too.
  const ready = await readyListingByApi(page.request);
  const refused = await page.request.post(`/api/v1/listings/${ready.id}/submit`);
  expect(refused.status()).toBe(409);
  expect(((await refused.json()) as { error: { code: string } }).error.code).toBe('PROFILE_INCOMPLETE');

  // A new listing, whose address changes in place once it is saved.
  const title = `Kayak for two ${Date.now()}`;
  await page.goto('/listings/new?step=basics');
  await page.getByLabel(en.builder.basics.title, { exact: true }).fill(title);
  await expect(page).toHaveURL(/\/listings\/[^/]+\/edit\?step=basics$/);
  const draft = new URL(page.url()).pathname;
  await page
    .getByRole('navigation', { name: en.builder.steps.label })
    .getByRole('link', { name: new RegExp(en.builder.steps.rules) })
    .click();
  await expect(page.getByText(notice.lend)).toBeVisible();
  await expect(page.getByRole('button', { name: en.builder.submit.send, exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: notice.button }).click();
  await giveBothTicks(page);

  await expect(page).toHaveURL(new RegExp(`${draft}\\?step=rules$`));
  await expect(page.getByRole('button', { name: en.builder.submit.send, exact: true })).toBeVisible();
  const saved = (await (await page.request.get(`/api/v1${draft.replace('/edit', '')}`)).json()) as {
    listing?: { title: string };
  };
  expect(JSON.stringify(saved)).toContain(title);
});
