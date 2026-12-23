import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor } from './support/accounts';
import { publishListing, type Published } from './support/catalog';
import { serveBlankMapTiles } from './support/listings';

/**
 * The results' map: from 1024px a sticky map beside the list, on a phone a "Map" pill that opens it
 * full screen. Spots are ~1 km cells of the API's grid; the tiles are answered locally (no OpenStreetMap).
 */
const m = en.catalog.map;
const card = (page: Page, title: string) =>
  page.locator('li', { has: page.getByRole('link', { name: title }) });
const pin = (page: Page, name: RegExp) =>
  page.getByRole('button', { name }).and(page.locator('.leaflet-marker-icon'));

let word: string;
let cheap: Published;
let middle: Published;
let far: Published;
/** A second search: neighbouring cells in the centre and one far out, so the fitted view crowds the centre. */
let crowd: string;

const randomWord = () =>
  Array.from({ length: 12 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');

/** The boxes of the pills on screen; none may cover another. */
async function pillsApart(page: Page) {
  const boxes = await page
    .locator('.yoyo-map-pin')
    .evaluateAll((pins) => pins.map((pin) => pin.getBoundingClientRect().toJSON() as DOMRect));
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const cover = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      expect(cover, `pills ${i} and ${j} overlap`).toBe(false);
    }
  return boxes.length;
}

/** Whether a box lies wholly inside the viewport. */
async function onScreen(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  const view = page.viewportSize()!;
  return Boolean(
    box && box.y >= 0 && box.x >= 0 && box.y + box.height <= view.height && box.x + box.width <= view.width,
  );
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
  // Random letters from the first one: the search is fuzzy, and a word sharing a long start with an earlier
  // run's (uniqueWord's time prefix) would find that run's items too.
  word = randomWord();
  // Two items in one cell of the 0.01° grid (the old town), one ~4 km away.
  cheap = await publishListing(browser, {
    title: `Cheap ${word}`,
    fields: { dailyCents: 900, lat: 56.9496, lng: 24.1052 },
  });
  middle = await publishListing(browser, {
    title: `Middle ${word}`,
    fields: { dailyCents: 1200, lat: 56.9491, lng: 24.1061 },
  });
  far = await publishListing(browser, {
    title: `Far ${word}`,
    fields: { dailyCents: 2500, lat: 56.9712, lng: 24.1534 },
  });
  crowd = randomWord();
  // Eight neighbouring cells around the old town (each next to the last on the 0.01° grid), and one 25 km out.
  const spots: [number, number][] = [
    [56.9496, 24.1052],
    [56.9596, 24.1052],
    [56.9396, 24.1052],
    [56.9496, 24.1152],
    [56.9496, 24.0952],
    [56.9596, 24.1152],
    [56.9396, 24.0952],
    [56.9546, 24.1252],
    [57.17, 24.35],
  ];
  for (const [index, [lat, lng]] of spots.entries())
    await publishListing(browser, {
      title: `Spot ${index} ${crowd}`,
      fields: { dailyCents: 700 + index * 150, lat, lng },
    });
});

test.beforeEach(async ({ context, page }) => {
  await asOwnVisitor(context);
  await serveBlankMapTiles(page);
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the map stands beside the list: pills, attribution, zoom, and the same query as the list', async ({
    page,
  }) => {
    const asked = page.waitForRequest((r) => r.url().includes('/api/v1/catalog/map'));
    await page.goto(`/search?q=${word}`);
    const query = new URL((await asked).url()).searchParams;
    expect(query.get('q')).toBe(word);
    expect(query.has('page')).toBe(false);

    const map = page.getByRole('region', { name: m.label });
    await expect(map).toBeVisible();
    // The list comes first; the map is its right column.
    const list = await page.getByRole('link', { name: cheap.title }).boundingBox();
    const box = await map.boundingBox();
    expect(box!.x).toBeGreaterThan(list!.x + list!.width);
    expect(box!.width).toBeGreaterThan(400);
    // Three cards a row beside it.
    expect(await page.locator('ul[data-columns="3"]').count()).toBe(1);

    await expect(pin(page, /2 items here, from €9/)).toHaveText('2 things');
    await expect(pin(page, /1 item here, €25/)).toHaveText('€25');
    await expect(map.locator('.leaflet-control-attribution')).toContainText('© OpenStreetMap contributors');
    await expect(map.getByRole('button', { name: m.zoomIn })).toBeVisible();
    await expect(map.getByRole('button', { name: m.zoomOut })).toBeVisible();

    // Flat: no shadow on a pill or the zoom capsule.
    const shadows = await page.evaluate(() =>
      [...document.querySelectorAll('.yoyo-map-pin, .leaflet-control-zoom')].map(
        (e) => getComputedStyle(e).boxShadow,
      ),
    );
    expect(new Set(shadows)).toEqual(new Set(['none']));
  });

  test('a card lights its pin, a pin lights its cards', async ({ page }) => {
    await page.goto(`/search?q=${word}`);
    const farPin = pin(page, /1 item here, €25/);
    await expect(farPin).toBeVisible();
    await expect(farPin).not.toHaveClass(/is-active/);
    await card(page, far.title).hover();
    await expect(farPin).toHaveClass(/is-active/);
    // The filled pill is the accent (after its short colour change).
    const accent = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--accent)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    await expect
      .poll(() => farPin.locator('.yoyo-map-pin').evaluate((e) => getComputedStyle(e).backgroundColor))
      .toBe(accent);

    await page.mouse.move(5, 5);
    await expect(farPin).not.toHaveClass(/is-active/);
    await pin(page, /2 items here/).hover();
    await expect(card(page, cheap.title)).toHaveAttribute('data-map-active', '');
    await expect(card(page, middle.title)).toHaveAttribute('data-map-active', '');
    await expect(card(page, far.title)).not.toHaveAttribute('data-map-active', '');
  });

  test('a pin narrows the list to its spot, "Show all" brings the rest back; the keyboard can do it too', async ({
    page,
  }) => {
    await page.goto(`/search?q=${word}`);
    await pin(page, /2 items here/).click();
    await expect(page.getByText('2 items in this spot')).toBeVisible();
    await expect(page.getByRole('link', { name: cheap.title })).toBeVisible();
    await expect(page.getByRole('link', { name: middle.title })).toBeVisible();
    await expect(page.getByRole('link', { name: far.title })).toHaveCount(0);
    await expect(pin(page, /2 items here/)).toHaveClass(/is-active/);
    await page.getByRole('button', { name: m.showAll }).click();
    await expect(page.getByRole('link', { name: far.title })).toBeVisible();

    // Enter on a focused pill picks it.
    await pin(page, /1 item here, €25/).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('1 item in this spot')).toBeVisible();
    await expect(page.getByRole('link', { name: cheap.title })).toHaveCount(0);
  });

  test('the filters ask the map again with the new query', async ({ page }) => {
    await page.goto(`/search?q=${word}`);
    await expect(pin(page, /1 item here, €25/)).toBeVisible();
    const asked = page.waitForRequest(
      (r) => r.url().includes('/api/v1/catalog/map') && r.url().includes('priceMax=2000'),
    );
    const bar = page.locator('[data-filter-bar]');
    await bar.getByRole('button', { name: en.catalog.filters.short.price, exact: true }).click();
    const panel = page.getByRole('dialog', { name: en.catalog.filters.price });
    await panel.getByLabel(en.catalog.filters.priceTo).fill('20');
    await panel.getByLabel(en.catalog.filters.priceTo).press('Enter');
    await page.keyboard.press('Escape');
    expect(new URL((await asked).url()).searchParams.get('q')).toBe(word);
    await expect(pin(page, /1 item here, €25/)).toHaveCount(0);
    await expect(pin(page, /2 items here/)).toBeVisible();
  });

  test('the map can be skipped from the keyboard, and the list stays the main content', async ({ page }) => {
    await page.goto(`/search?q=${word}`);
    await expect(pin(page, /2 items here/)).toBeVisible();
    const skip = page.getByRole('link', { name: m.skip });
    await skip.focus();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    const focused = await page.evaluate(() => document.activeElement?.closest('[data-results-map]') !== null);
    expect(focused).toBe(false);
    // The list is in <main> before the map in reading order.
    const order = await page.evaluate(() => {
      const list = document.querySelector('ul[data-columns="3"]')!;
      const map = document.querySelector('[data-results-map]')!;
      return Boolean(list.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order).toBe(true);
  });

  test('the map’s foot (zoom, attribution) is on screen before and after scrolling', async ({ page }) => {
    await page.goto(`/search?q=${crowd}`);
    await expect(page.locator('.yoyo-map-pin').first()).toBeVisible();
    for (const scroll of [0, 600]) {
      await page.evaluate((y) => window.scrollTo(0, y), scroll);
      await page.waitForTimeout(700); // the header hides and the column follows
      for (const selector of [
        '.leaflet-control-attribution',
        '.leaflet-control-zoom-in',
        '.leaflet-control-zoom-out',
      ])
        expect(await onScreen(page, selector), `${selector} at scroll ${scroll}`).toBe(true);
    }
  });

  test('dark theme tones the tiles dark, light pale', async ({ page }) => {
    await page.goto(`/search?q=${word}`);
    await expect(pin(page, /2 items here/)).toBeVisible();
    const tone = () => page.locator('.leaflet-tile-pane').evaluate((e) => getComputedStyle(e).filter);
    expect(await tone()).not.toContain('invert');
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    expect(await tone()).toContain('invert');
  });
});

test.describe('pills never cover each other', () => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`at ${viewport.width}: neighbouring spots share one pill until a closer look`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(`/search?q=${crowd}`);
      if (viewport.width < 1024) await page.getByRole('button', { name: m.open, exact: true }).click();
      await expect(page.locator('.yoyo-map-pin').first()).toBeVisible();
      const first = await pillsApart(page);
      // The centre is drawn as one pill for several spots; picking it comes closer and parts them.
      const merged = page
        .getByRole('button', { name: /items in this area/ })
        .and(page.locator('.leaflet-marker-icon'));
      await expect(merged.first()).toBeVisible();
      await merged.first().click();
      await expect.poll(() => page.locator('.yoyo-map-pin').count()).toBeGreaterThan(first);
      await pillsApart(page);
    });
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the list alone; "Map" opens it full screen, "List" and Escape close it; Leaflet loads only then', async ({
    page,
  }) => {
    const mapCalls: string[] = [];
    const leafletScripts: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/api/v1/catalog/map')) mapCalls.push(r.url());
    });
    page.on('response', async (r) => {
      if (r.request().resourceType() !== 'script') return;
      const body = await r.text().catch(() => '');
      if (body.includes('_leaflet_id')) leafletScripts.push(r.url());
    });
    await page.goto(`/search?q=${word}`);
    await expect(page.getByRole('link', { name: cheap.title })).toBeVisible();
    await expect(page.getByRole('region', { name: m.label })).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(mapCalls).toEqual([]);
    expect(leafletScripts).toEqual([]);

    const open = page.getByRole('button', { name: m.open, exact: true });
    await expect(open).toBeVisible();
    await open.click();
    const sheet = page.getByRole('dialog', { name: m.label });
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
    await expect(sheet.getByRole('region', { name: m.label })).toBeVisible();
    await expect(pin(page, /2 items here/)).toBeVisible();
    expect(leafletScripts.length).toBeGreaterThan(0);
    // The focus starts on "List" and stays in the sheet.
    await expect(sheet.getByRole('button', { name: m.close, exact: true })).toBeFocused();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog')))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(open).toBeFocused();

    await open.click();
    await page
      .getByRole('dialog', { name: m.label })
      .getByRole('button', { name: m.close, exact: true })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // A picked spot closes the sheet and narrows the list.
    await open.click();
    await pin(page, /1 item here, €25/).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('1 item in this spot')).toBeVisible();
    await expect(page.getByRole('link', { name: far.title })).toBeVisible();
    await expect(page.getByRole('link', { name: cheap.title })).toHaveCount(0);
  });
});

test.describe('with less motion', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } });

  test('the map does not animate its zoom', async ({ page }) => {
    await page.goto(`/search?q=${word}`);
    await expect(pin(page, /2 items here/)).toBeVisible();
    await expect(page.locator('.leaflet-container')).not.toHaveClass(/leaflet-zoom-anim|leaflet-fade-anim/);
  });
});
