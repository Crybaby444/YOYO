import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { asOwnVisitor, registerByApi } from './support/accounts';
import { animationsDone, fontsReady } from './support/layout';
import { readyListingByApi, submitByApi } from './support/listings';

/**
 * One structure for the whole profile (owner: "too many sizes, too much empty space, no single
 * structure"): on a computer the header, First steps, the tabs and the items all start on the page's one left
 * edge, the header's actions are one compact group of one height, and no empty band opens between the blocks.
 * Your own profile and someone else's share it.
 */
const WIDTHS = [1440, 1024];

async function left(locator: Locator): Promise<number> {
  return (await locator.boundingBox())!.x;
}

/** Where the page's content starts: the left of `main` plus its padding (the edge of the logo above it). */
async function pageEdge(page: Page): Promise<number> {
  return page
    .locator('main')
    .first()
    .evaluate((el) => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft));
}

/** The header's actions: every button and link in the row share one height of 44px, and none is stretched. */
async function expectCompactActions(row: Locator) {
  const boxes = await row.locator(':is(a, button):visible').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { height: r.height, width: r.width };
    }),
  );
  expect(boxes.length).toBeGreaterThanOrEqual(2);
  for (const box of boxes) expect(box.height).toBeCloseTo(44, 0);
  for (const box of boxes) expect(box.width).toBeLessThan(260);
}

/** The vertical gaps between consecutive blocks, each at most 96px. */
async function expectNoEmptyBands(blocks: Locator[]) {
  for (let i = 1; i < blocks.length; i++) {
    const above = (await blocks[i - 1]!.boundingBox())!;
    const below = (await blocks[i]!.boundingBox())!;
    const gap = below.y - (above.y + above.height);
    expect(gap, `gap before block ${i}`).toBeGreaterThanOrEqual(0);
    expect(gap, `gap before block ${i}`).toBeLessThanOrEqual(96);
  }
}

async function expectCleanPage(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await animationsDone(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
}

for (const width of WIDTHS) {
  test(`your own profile at ${width}: one left edge, one action height, no empty bands`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await registerByApi(page.request);
    const me = (await (await page.request.get('/api/v1/me')).json()) as { user: { id: string } };
    await page.goto(`/u/${me.user.id}`);
    const header = page.locator('[data-profile-header]');
    const actions = header.locator('[data-profile-actions="own"]');
    const steps = page.locator('[data-first-steps]');
    const tabs = page.getByRole('tablist');
    const firstCell = page.locator('[role="tabpanel"]:not([hidden]) > *').first();
    await expect(actions).toBeVisible();
    await expect(steps).toBeVisible();
    await expect(firstCell).toBeVisible();
    await fontsReady(page);

    const edge = await pageEdge(page);
    const avatar = header.locator('span[aria-hidden="true"]').first();
    for (const [name, block] of [
      ['avatar', avatar],
      ['first steps', steps],
      ['tabs', tabs],
      ['first block', firstCell],
    ] as const) {
      expect(Math.abs((await left(block)) - edge), `${name} on the page's edge`).toBeLessThan(1.5);
    }
    // The name, its meta line and the actions share one edge of their own column, beside the avatar.
    const column = await left(header.locator('#profile-name'));
    expect(Math.abs((await left(actions)) - column)).toBeLessThan(1.5);
    await expectCompactActions(actions);
    await expectNoEmptyBands([header, steps, tabs, firstCell]);
    await expectCleanPage(page);
  });

  test(`someone else's profile at ${width}: the same edge, actions and rhythm`, async ({
    browser,
    baseURL,
  }) => {
    const ownerContext = await browser.newContext({ baseURL });
    await asOwnVisitor(ownerContext);
    const owner = await ownerContext.newPage();
    await registerByApi(owner.request, { name: 'Olga Ozola' });
    const listing = await readyListingByApi(owner.request, `Drill ${Date.now()}`);
    await submitByApi(owner.request, listing.id);
    const ownerId = ((await (await owner.request.get('/api/v1/me')).json()) as { user: { id: string } }).user
      .id;
    await ownerContext.close();

    const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.goto(`/u/${ownerId}`);
    const header = page.locator('[data-profile-header]');
    const actions = header.locator('[data-profile-actions="other"]');
    const tabs = page.getByRole('tablist');
    const firstCell = page.locator('[data-items-grid] li').first();
    await expect(actions).toBeVisible();
    await expect(firstCell).toBeVisible();
    await fontsReady(page);

    const edge = await pageEdge(page);
    for (const [name, block] of [
      ['avatar', header.locator('span[aria-hidden="true"]').first()],
      ['tabs', tabs],
      ['first block', firstCell],
    ] as const) {
      expect(Math.abs((await left(block)) - edge), `${name} on the page's edge`).toBeLessThan(1.5);
    }
    expect(Math.abs((await left(actions)) - (await left(header.locator('#profile-name'))))).toBeLessThan(1.5);
    await expectCompactActions(actions);
    await expectNoEmptyBands([header, tabs, firstCell]);
    await expectCleanPage(page);
    await context.close();
  });
}
