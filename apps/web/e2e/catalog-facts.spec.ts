import { expect, test } from '@playwright/test';
import { asOwnVisitor } from './support/accounts';
import { publishListing, uniqueWord } from './support/catalog';

/**
 * The facts and links at the foot of a category page. The items stand in a town of their own, so
 * the facts of `/c/binoculars?city=<town>` are exactly this spec's, however many runs the database has seen.
 */
let town: string;
let townSlug: string;
let path: string;

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

test.beforeAll(async ({ browser, request }) => {
  test.setTimeout(150_000);
  // Named here, not once for the file: with two workers Playwright splits the file, and one worker may run this
  // for both parts. In one shared town the second run would double every count.
  town = `Faktu ${uniqueWord('ciems')}`;
  townSlug = town.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  path = `/c/binoculars?city=${townSlug}`;
  const place = (district: string) => ({ city: town, district });
  await publishListing(browser, {
    title: `Binoculars ${uniqueWord('far')}`,
    categorySlug: 'binoculars',
    fields: { ...place('Centrs'), dailyCents: 900, depositCents: 0 },
  });
  await publishListing(browser, {
    title: `Binoculars ${uniqueWord('far')}`,
    categorySlug: 'binoculars',
    fields: { ...place('Centrs'), dailyCents: 1200, depositCents: 5000 },
  });
  await publishListing(browser, {
    title: `Binoculars ${uniqueWord('far')}`,
    categorySlug: 'binoculars',
    fields: { ...place('Teika'), dailyCents: 2000, depositCents: 0 },
  });
  // Another top category with an item in the town: the foot links to it, in the same town.
  await publishListing(browser, {
    title: `Drill ${uniqueWord('bit')}`,
    categorySlug: 'drills-drivers',
    fields: place('Centrs'),
  });
  // The site keeps the items of every category counted for a minute (loadCategoryOverview). On a fresh database
  // that count may be from before the first drill, so the foot does not know Tools yet: wait for the next count.
  await expect
    .poll(async () => (await request.get(path)).text(), { timeout: 100_000, intervals: [1_000, 5_000] })
    .toContain(`href="/c/tools?city=${townSlug}"`);
});

test('the foot counts the category in the town and links its districts and the other categories', async ({
  page,
}) => {
  await page.goto(path);
  const foot = page.locator('[data-catalog-facts]');
  await expect(foot.getByRole('heading', { level: 2 })).toHaveText(`Binoculars in ${town}`);
  await expect(foot.locator('[data-facts-sentence]')).toHaveText(
    `Binoculars in ${town}: 3 items to rent from €9 a day. 2 items need no deposit.`,
  );
  const rows = await foot
    .locator('tr[data-fact]')
    .evaluateAll((trs) =>
      trs.map((tr) => [tr.querySelector('th')?.textContent, tr.querySelector('td')?.textContent]),
    );
  expect(rows).toEqual([
    ['Items', '3 items'],
    ['Lowest price a day', '€9'],
    ['Without a deposit', '2 items'],
    ['Districts with items', '2 districts'],
  ]);

  const districts = foot.getByRole('navigation', { name: 'By district' }).getByRole('link');
  await expect(districts).toHaveCount(2);
  await expect(districts.first()).toHaveAccessibleName('Centrs, 2 items');
  await expect(districts.first()).toHaveAttribute('href', `/c/binoculars?city=${townSlug}&district=centrs`);
  await expect(districts.nth(1)).toHaveAttribute('href', `/c/binoculars?city=${townSlug}&district=teika`);

  const others = foot.getByRole('navigation', { name: `Other categories in ${town}` });
  await expect(others.getByRole('link', { name: 'Tools', exact: true })).toHaveAttribute(
    'href',
    `/c/tools?city=${townSlug}`,
  );
  // The page's own top category is not among the others.
  await expect(others.getByRole('link', { name: 'Photo & video' })).toHaveCount(0);

  // A district link leads to the category's results in that district.
  await districts.nth(1).click();
  await expect(page).toHaveURL(new RegExp(`/c/binoculars\\?city=${townSlug}&district=teika$`));
  await expect(page.locator('[data-title-count]')).toHaveText('1');
});

test('the foot stands under the results, and the head keeps no text under the title (T-028)', async ({
  page,
}) => {
  await page.goto(path);
  const foot = page.locator('[data-catalog-facts]');
  await expect(foot).toBeVisible();
  const lastCard = page.locator('main a[href*="/listings/"]').last();
  const [cardBox, footBox] = [await lastCard.boundingBox(), await foot.boundingBox()];
  expect(footBox!.y).toBeGreaterThan(cardBox!.y + cardBox!.height);
  // Nothing of the foot in the head, and no paragraph under the title there (only the trust line).
  const head = page.locator('main header').first();
  await expect(head.locator('[data-catalog-facts], [data-facts-sentence]')).toHaveCount(0);
  await expect(head.locator('p:not([data-trust-line] *)')).toHaveCount(0);
});

test('the links are in the server-rendered page, and the description leads with the facts', async ({
  page,
  request,
}) => {
  const html = await (await request.get(path)).text();
  expect(html).toContain(`href="/c/binoculars?city=${townSlug}&amp;district=centrs"`);
  expect(html).toContain(`href="/c/tools?city=${townSlug}"`);

  await page.goto(path);
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  // How many items from what price in the page's city, then what the category is for
  // when it fits (the test town's long name leaves no room for the second sentence).
  expect(description).toMatch(new RegExp(`^3 items to rent from €9 a day, from people in ${town}\\.`));
  expect(description!.length).toBeLessThanOrEqual(160);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description!);
});

test('in Latvian and Russian the foot speaks the language', async ({ page }) => {
  await page.goto(`/lv/c/binokli?city=${townSlug}`);
  const lv = page.locator('[data-catalog-facts]');
  await expect(lv.getByRole('heading', { level: 2 })).toContainText(`– ${town}`);
  await expect(lv.locator('tr[data-fact="items"] td')).toHaveText('3 lietas');
  await expect(lv.getByRole('navigation', { name: 'Pa rajoniem' }).getByRole('link').first()).toHaveAttribute(
    'href',
    `/lv/c/binokli?city=${townSlug}&district=centrs`,
  );

  await page.goto(`/ru/c/binokli?city=${townSlug}`);
  const ru = page.locator('[data-catalog-facts]');
  await expect(ru.locator('tr[data-fact="items"] td')).toHaveText('3 вещи');
  await expect(ru.locator('tr[data-fact="noDeposit"] td')).toHaveText('2 вещи');
});

test('no foot where the category has no items in the town, and none on search', async ({ page }) => {
  await page.goto(`/c/walkie-talkies?city=${townSlug}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('[data-catalog-facts]')).toHaveCount(0);

  await page.goto(`/search?q=binoculars&city=${townSlug}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('[data-catalog-facts]')).toHaveCount(0);
});

test('on the country view each district names its town, and no two district links read the same', async ({
  page,
}) => {
  await page.goto('/c/binoculars');
  const links = page
    .locator('[data-catalog-facts]')
    .getByRole('navigation', { name: 'By district' })
    .getByRole('link');
  const texts = await links.allTextContents();
  expect(texts.length).toBeGreaterThan(0);
  expect(new Set(texts).size).toBe(texts.length);
  await expect(links.filter({ hasText: `Centrs, ${town}` })).toHaveAccessibleName(`Centrs, ${town}, 2 items`);
  await expect(links.filter({ hasText: `Centrs, ${town}` })).toHaveAttribute(
    'href',
    `/c/binoculars?city=${townSlug}&district=centrs`,
  );
});
