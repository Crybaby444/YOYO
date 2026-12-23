import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { publishListing, uniqueWord, type Published } from './support/catalog';

/** Runs with its own config, against a stand-in API (see support/playwright.api-away.config.ts). */
const api = (mode: 'hang' | 'refuse' | '500' | 'pass' | `wake/${number}`) =>
  fetch(`http://localhost:4134/mode/${mode}`);

/** Room for one wait on a busy machine (6 s for the data, 2 s for the address): waiting twice takes 12 s or more. */
const ONE_WAIT_MS = 11_000;

const LISTING = '/listings/zzzzzzzzzzzzzzzz';
const PERSON = '/u/zzzzzzzzzzzzzzzz';

/** Opens the page and says how long the first byte took. */
async function open(page: Page, path: string) {
  const start = Date.now();
  const response = await page.goto(path, { waitUntil: 'commit' });
  return { status: response!.status(), waited: Date.now() - start };
}

for (const mode of ['hang', 'refuse', '500'] as const) {
  test.describe(`API away: ${mode}`, () => {
    test.beforeEach(() => api(mode));

    test('the home answers in time and shows no empty lists', async ({ page }) => {
      const { status, waited } = await open(page, '/');
      expect(status).toBe(200);
      expect(waited).toBeLessThan(ONE_WAIT_MS);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('main')).not.toContainText(/\b0 (items|things|reviews)/i);
    });

    test('catalog and category: 5xx with the catalog words, never a 404', async ({ page }) => {
      for (const path of ['/c', '/c/game-consoles']) {
        const { status, waited } = await open(page, path);
        expect(status).toBe(500);
        expect(waited).toBeLessThan(ONE_WAIT_MS);
        await expect(page.getByRole('heading', { name: en.catalog.error.title })).toBeVisible();
      }
    });

    test('a listing and a person we could not ask about are not "not found"', async ({ page }) => {
      for (const path of [LISTING, PERSON]) {
        const { status, waited } = await open(page, path);
        expect(status).toBe(500);
        expect(waited).toBeLessThan(ONE_WAIT_MS);
        await expect(page.getByRole('heading', { name: en.error.title })).toBeVisible();
      }
    });

    test('sign-in by code says it did not work and keeps the address', async ({ page }) => {
      // Loaded in full: an Enter before the page's script is ready sends the plain form and reloads the page.
      await page.goto('/login');
      const email = page.locator('input[type=email]');
      await email.fill('someone@yoyo.test');
      await email.press('Enter');
      await expect(page.locator('form [role=alert]').first()).toBeVisible({ timeout: 25_000 });
      await expect(email).toHaveValue('someone@yoyo.test');
    });
  });
}

test('"Try again" shows that it is asking, and can be pressed again when nobody answered', async ({
  page,
}) => {
  for (const [path, name] of [
    ['/c', en.catalog.error.retry],
    [LISTING, en.error.retry],
  ] as const) {
    await api('500');
    await open(page, path);
    const again = page.getByRole('button', { name });
    await expect(again).toBeVisible();
    await api('hang');
    await again.click();
    await expect(again).toHaveAttribute('aria-busy', 'true');
    await expect(again).toBeEnabled({ timeout: 15_000 });
  }
});

test.describe('the database wakes up', () => {
  let item: Published;

  test.beforeAll(async ({ browser, baseURL }) => {
    await api('pass');
    const owner = await browser.newContext({ baseURL });
    await asOwnVisitor(owner);
    await registerByApi(owner.request);
    const { user } = (await (await owner.request.get('/api/v1/me')).json()) as { user: { id: string } };
    item = await publishListing(browser, {
      title: `Drill ${uniqueWord('wake')}`,
      owner: { request: owner.request, id: user.id },
    });
  });

  for (const [name, path, shows] of [
    ['the home', () => '/', () => `text=${item.title}`],
    ['all categories', () => '/c', () => 'a[href^="/c/"]'],
    ['a category', () => '/c/drills-drivers', () => `text=${item.title}`],
    ['a listing', () => `/listings/${item.id}-${item.slug}`, () => `h1:has-text("${item.title}")`],
    ['a search', () => `/search?q=${item.title.split(' ')[1]}`, () => `text=${item.title}`],
    ['a person', () => `/u/${item.ownerId}`, () => `text=${item.title}`],
  ] as const) {
    test(`in 4 s: its first visitor gets ${name}`, async ({ page }) => {
      await api('wake/4000');
      const { status, waited } = await open(page, path());
      expect(status).toBe(200);
      expect(waited).toBeGreaterThan(3500);
      await expect(page.locator('main').locator(shows()).first()).toBeVisible();
    });
  }

  test('in 8 s: whoever came too early presses "Try again" once', async ({ page }) => {
    await api('wake/8000');
    const { status } = await open(page, '/c');
    expect(status).toBe(500);
    await page.getByRole('button', { name: en.catalog.error.retry }).click();
    await expect(page.locator('main a[href^="/c/"]').first()).toBeVisible({ timeout: 10_000 });
  });
});

// Last: from here on the server keeps the categories (5 minutes), and /c opens without the API.
test('when the API answers again, "Try again" fills the page without a reload', async ({ page }) => {
  await api('500');
  await open(page, '/c');
  const again = page.getByRole('button', { name: en.catalog.error.retry });
  await expect(again).toBeVisible();
  await api('pass');
  await again.click();
  await expect(page.locator('main a[href^="/c/"]').first()).toBeVisible();
});
