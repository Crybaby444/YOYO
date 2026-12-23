import { expect, test, type Page } from '@playwright/test';
import deals from '../messages/deals/en.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor, registerByApi, signInWithForm } from './support/accounts';
import { publishListing, uniqueWord, type Published } from './support/catalog';

const m = en.catalog;
const book = deals.booking;

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

/** `YYYY-MM-DD` of today in Riga plus `days`. */
function dayFromToday(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Riga' }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The booking calendar's button of a day (plan 8b's picker marks each with `data-date`). */
const dayButton = (page: Page, day: string) => page.locator(`[data-booking-panel] [data-date="${day}"]`);

/**
 * The panel loads the booking terms itself: wait for it, then open the calendar from the From field
 * (the item page's booking box keeps it folded until then).
 */
async function calendarReady(page: Page) {
  await expect(page.locator('[data-range-status]')).toBeVisible();
  const from = page.locator('[data-booking-panel] [data-open-calendar="from"]');
  if ((await from.getAttribute('aria-expanded')) === 'false') await from.click();
  await expect(page.locator('[data-booking-panel] [role="grid"]').first()).toBeVisible();
}

/**
 * Pages the booking calendar to the month of `day`, back or forward. Forward only failed near a month's
 * end: on 27 Nov the test paged on to December to see day +4, then could not find day +2 (29 Nov).
 */
async function showMonthOf(page: Page, day: string) {
  const panel = page.locator('[data-booking-panel]');
  for (let i = 0; i < 6 && !(await dayButton(page, day).count()); i++) {
    const shown = await panel
      .locator('[data-date]')
      .evaluateAll((days) => days.map((d) => d.getAttribute('data-date') ?? '').sort());
    const back = shown.length > 0 && day < shown[0]!;
    await panel.getByRole('button', { name: back ? book.calendar.previous : book.calendar.next }).click();
  }
}

/** Picks a period on the booking calendar, paging to each day's month. */
async function pickPeriod(page: Page, start: string, end: string) {
  await calendarReady(page);
  for (const day of [start, end]) {
    await showMonthOf(page, day);
    await dayButton(page, day).click();
  }
}

let drill: Published;
let word: string;

test.beforeAll(async ({ browser }) => {
  word = uniqueWord('drill');
  drill = await publishListing(browser, { title: `Cordless ${word} 18V` });
});

test('catalog → search with suggestions → filter → item → calculator → sign in to book', async ({ page }) => {
  await page.goto('/c');
  await expect(page.getByRole('heading', { level: 1, name: m.allTitle })).toBeVisible();

  // The header's combobox (the site's one search, stretched out in the bar) suggests the item while typing;
  // Enter on the text searches.
  const box = page.getByRole('banner').getByRole('combobox', { name: en.nav.search });
  await box.fill(word);
  const suggestion = page.getByRole('option', { name: new RegExp(word) });
  await expect(suggestion).toBeVisible();
  await expect(box).toHaveAttribute('aria-expanded', 'true');
  await box.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/search\\?q=${word}`));
  await expect(page.getByRole('heading', { level: 1, name: `“${word}”` })).toBeVisible();
  await expect(page.getByRole('link', { name: drill.title })).toBeVisible();

  // The count is the title's chip; the filters are pills of one bar (owner, 2026-11-29).
  const bar = page.locator('[data-filter-bar]');
  // A price filter goes to the address, in whole euros, and keeps the item (15 € a day).
  await bar.getByRole('button', { name: m.filters.short.price, exact: true }).click();
  const panel = page.getByRole('dialog', { name: m.filters.price });
  await panel.getByLabel(m.filters.priceFrom).fill('10');
  await panel.getByLabel(m.filters.priceTo).fill('20');
  await panel.getByLabel(m.filters.priceTo).press('Enter');
  await expect(page).toHaveURL(/price_min=10/);
  await expect(page).toHaveURL(/price_max=20/);
  await expect(bar.getByRole('button', { name: '€10–20 a day', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: drill.title })).toBeVisible();

  // Too cheap a range leaves nothing, with a way back, and what is new in the catalog meanwhile.
  await panel.getByLabel(m.filters.priceTo).fill('12');
  await panel.getByLabel(m.filters.priceTo).press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: m.empty.title })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: m.freshInstead })).toBeVisible();
  await page
    .getByRole('button', { name: m.active.resetAll })
    .or(page.getByRole('link', { name: m.empty.reset }))
    .first()
    .click();
  await expect(page).not.toHaveURL(/price_max/);

  await page.getByRole('link', { name: drill.title }).click();
  await expect(page).toHaveURL(new RegExp(`/listings/${drill.id}-${drill.slug}$`));
  // No "Renting … on Yoyo" block on the item page (owner; seo.spec checks the same).
  await expect(page.getByRole('heading', { level: 2, name: /^Renting .+ on Yoyo$/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: drill.title })).toBeVisible();
  await expect(page.locator('[data-range-status]')).toHaveText(book.pickStart);

  // 7 days at 15 € with 10 % off for a week: 94.50 rent, the fee in force (10 %: the specs turn a new account's
  // free month off; from the booking terms) and the 50 € deposit, as the domain's quote computes it.
  await pickPeriod(page, dayFromToday(2), dayFromToday(8));
  await expect(page.locator('[data-range-status]')).toContainText('7 days');
  const terms = (await (await page.request.get(`/api/v1/listings/${drill.id}/booking-terms`)).json()) as {
    servicePercent: number;
  };
  const fee = Math.round((9450 * terms.servicePercent) / 100);
  await expect(page.locator('[data-booking-panel] [data-total]')).toHaveText(
    `€${((9450 + fee + 5000) / 100).toFixed(2)}`,
  );

  await page.getByRole('link', { name: book.signIn }).click();
  await expect(page).toHaveURL(
    new RegExp(`/login\\?next=${encodeURIComponent(`/listings/${drill.id}-${drill.slug}`)}`),
  );
});

test('days the owner closed are struck through and cannot be picked; a renter requests other days', async ({
  page,
  browser,
}) => {
  const listing = await publishListing(browser, { title: `Booked ${uniqueWord('saw')}` });
  const { listing: own } = (await (
    await listing.ownerRequest.get(`/api/v1/listings/${listing.id}`)
  ).json()) as { listing: { version: number } };
  const closed = await listing.ownerRequest.put(`/api/v1/listings/${listing.id}/unavailability`, {
    data: { version: own.version, periods: [{ start: dayFromToday(4), end: dayFromToday(5) }] },
  });
  expect(closed.status(), await closed.text()).toBe(200);

  await registerByApi(page.request, { name: 'Līga Kalniņa' });
  await page.goto(`/listings/${listing.id}-${listing.slug}`);
  await calendarReady(page);
  await showMonthOf(page, dayFromToday(4));
  await expect(dayButton(page, dayFromToday(4))).toHaveAccessibleName(new RegExp(book.taken));
  await expect(dayButton(page, dayFromToday(4))).toHaveAttribute('aria-disabled', 'true');

  // A period across closed days has no price, and says why.
  await pickPeriod(page, dayFromToday(2), dayFromToday(7));
  await expect(page.getByText(book.crossesTaken)).toBeVisible();
  await expect(page.getByRole('button', { name: book.send })).toBeDisabled();

  await pickPeriod(page, dayFromToday(6), dayFromToday(8));
  await expect(page.locator('[data-range-status]')).toContainText('3 days');
  await page.getByLabel(book.message).fill('Hi! I would pick it up in the morning.');
  await page.getByRole('button', { name: book.send }).click();
  // The request is a deal now: its page opens.
  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}$/);
});

test('the owner sees their own item without the booking button', async ({ browser }) => {
  const context = await browser.newContext();
  await asOwnVisitor(context);
  const page = await context.newPage();
  const cookies = await drill.ownerRequest.storageState();
  await context.addCookies(cookies.cookies);
  await page.goto(`/listings/${drill.id}-${drill.slug}`);
  await expect(page.getByText(book.own)).toBeVisible();
  await expect(page.getByRole('button', { name: book.send })).toHaveCount(0);
  await context.close();
});

test('the heart saves an item at once, and Favourites lists it', async ({ page }) => {
  await registerByApi(page.request);
  await page.goto(`/search?q=${word}`);
  const heart = page.getByRole('button', { name: en.favorites.add.replace('{title}', drill.title) });
  await heart.click();
  await expect(
    page.getByRole('button', { name: en.favorites.remove.replace('{title}', drill.title) }),
  ).toHaveAttribute('aria-pressed', 'true');

  // Favourites are private and live on the Saved page (owner D7, 2026-12-11), Items first.
  await page.goto('/saved');
  await expect(
    page.getByRole('tab', { name: new RegExp(`^${en.saved.items}`), selected: true }),
  ).toBeVisible();
  await expect(page.getByRole('tabpanel').getByRole('link', { name: drill.title })).toBeVisible();
});

test('a heart pressed just before leaving the page is kept, and so is one taken off (T-139)', async ({
  page,
}) => {
  await registerByApi(page.request);
  // The request is on its way for 300 ms, so the page is gone before it arrives.
  const sent: { method: string; bytes: number }[] = [];
  await page.route('**/api/v1/me/favorites/*', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.continue();
    sent.push({ method: request.method(), bytes: request.postDataBuffer()?.length ?? 0 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  const saved = async () =>
    ((await (await page.request.get('/api/v1/me/favorites/ids')).json()) as { ids: string[] }).ids;

  await page.goto(`/search?q=${word}`);
  await page.getByRole('button', { name: en.favorites.add.replace('{title}', drill.title) }).click();
  await page.goto('/faq');
  await expect.poll(saved).toEqual([drill.id]);

  await page.goto(`/search?q=${word}`);
  await page.getByRole('button', { name: en.favorites.remove.replace('{title}', drill.title) }).click();
  await page.goto('/faq');
  await expect.poll(saved).toEqual([]);
  // A browser carries at most 64 KB for pages that are gone; these requests have no body.
  expect(sent).toEqual([
    { method: 'PUT', bytes: 0 },
    { method: 'DELETE', bytes: 0 },
  ]);
});

test('a visitor who presses the heart is asked to sign in and brought back', async ({ page }) => {
  await page.goto(`/search?q=${word}`);
  await page.getByRole('button', { name: en.favorites.add.replace('{title}', drill.title) }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fsearch/);
});

test('the item page holds no recently viewed strip: those live on the home (owner, 2026-11-29)', async ({
  page,
}) => {
  await page.goto(`/listings/${drill.id}-${drill.slug}`);
  await page.goto(`/listings/${drill.id}-${drill.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: m.recent.title })).toHaveCount(0);
});

test('the owner’s public profile lists the item and has no reviews yet', async ({ page }) => {
  await page.goto(`/listings/${drill.id}-${drill.slug}`);
  // The owner's name in their block is the way to the profile (owner, 2026-12-10: no "More from").
  await page
    .getByRole('link', { name: /^@janis\./ })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/u/${drill.ownerId}$`));
  // The first name big, the handle small under it, never the surname (owner, 2026-12-11).
  const header = page.locator('[data-profile-header]');
  await expect(header.getByRole('heading', { level: 1, name: 'Jānis', exact: true })).toBeVisible();
  await expect(header.getByText(/^@janis\./)).toBeVisible();
  await expect(page.getByRole('link', { name: drill.title })).toBeVisible();
  // Nothing empty for show: a visitor gets no Reviews and no Shops tab before there are some.
  await expect(page.getByRole('tab', { name: new RegExp(`^${en.profile.itemsTab}`) })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(1);
});

test('a guest who follows someone signs in, comes back to the profile and follows', async ({
  page,
  browser,
  baseURL,
}) => {
  const other = await browser.newContext({ baseURL });
  await asOwnVisitor(other);
  const { email, password } = await registerByApi(other.request);
  await other.close();

  const header = page.locator('[data-profile-header]');
  const stats = header.locator('[data-profile-stats]').getByRole('listitem');
  await page.goto(`/u/${drill.ownerId}`);
  // Items, followers, deals, zeros too; whom they follow is nobody's business.
  await expect(stats).toHaveText([/^[1-9]\d*\s*items?$/, /^0\s*followers$/, /^0\s*deals$/]);
  await expect(page.getByText(/following/i)).toHaveCount(0);

  // Reporting waits in the "⋯" menu.
  await expect(page.getByText(deals.report.user)).toHaveCount(0);
  await header.getByRole('button', { name: en.profile.more }).click();
  await expect(page.getByRole('menuitem', { name: deals.report.user })).toBeVisible();
  await page.keyboard.press('Escape');

  await header.getByRole('link', { name: en.people.follow, exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await signInWithForm(page, email, password, en.auth.login.submit);
  await expect(page).toHaveURL(new RegExp(`/u/${drill.ownerId}$`));

  await header.getByRole('button', { name: /^Follow @janis\./ }).click();
  await expect(stats.nth(1)).toHaveText(/^1\s*follower$/);
  await stats.nth(1).getByRole('button').click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Back shows the page as it was kept, but the number is today's: after a follow and after an unfollow.
  const visitItemAndBack = async () => {
    await page.getByRole('link', { name: drill.title }).first().click();
    await expect(page).toHaveURL(/\/listings\//);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/u/${drill.ownerId}$`));
  };
  await visitItemAndBack();
  await expect(stats.nth(1)).toHaveText(/^1\s*follower$/);
  await header.getByRole('button', { name: /^Following @janis\./ }).click();
  await expect(stats.nth(1)).toHaveText(/^0\s*followers$/);
  await visitItemAndBack();
  await expect(stats.nth(1)).toHaveText(/^0\s*followers$/);
});

test('the catalog is one page, reached from the header, not the footer (owner, 2026-11-16, 2026-11-29)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Catalog' })).toHaveCount(0);
  await page.getByRole('banner').getByRole('link', { name: 'Catalog' }).click();
  await expect(page).toHaveURL(/\/c$/);
  // The page is the categories and nothing else: what is new and what was viewed live on the home.
  await expect(page.getByRole('heading', { level: 2, name: m.fresh })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: m.allCategories })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: m.recent.title })).toHaveCount(0);
  // Every root category is a plain link on /c (for search engines and the keyboard).
  expect(await page.getByRole('main').locator('a[href^="/c/"]').count()).toBeGreaterThanOrEqual(13);
  await page.getByRole('main').locator('a[href="/c/tools"]').first().click();
  await expect(page).toHaveURL(/\/c\/tools$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Tools' })).toBeVisible();
});
