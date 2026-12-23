import { expect, test, type Page } from '@playwright/test';
import { publishListing, uniqueWord } from './support/catalog';
import { fontsReady } from './support/layout';

/**
 * The home's composition (owner 2026-12-18: "слишком отцентровано и много пустого места"): every block after
 * the first screen reads from the left edge of the page's content and leaves no empty band — at most 160px of
 * nothing at 1440, 96px at 390 — while the hairlines between chapters stay. The first screen's wordmark is the page's
 * largest paint.
 */
const SIZES = [
  { width: 1440, height: 900, band: 160, margin: 32 },
  { width: 390, height: 844, band: 96, margin: 20 },
] as const;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeAll(async ({ browser }) => {
  // Near you, its cities and the shelf need things in the catalog (with a photo), in two cities.
  await publishListing(browser, { title: `Tent ${uniqueWord('compose')}` });
  await publishListing(browser, {
    title: `Kayak ${uniqueWord('compose')}`,
    fields: { city: 'Jūrmala', district: 'Majori', lat: 56.968, lng: 23.77 },
  });
});

/** The tallest vertical stretch of the page, between the first screen and the footer, where nothing is drawn. */
async function emptyBands(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector('main')!;
    const hero = document.querySelector('[data-home-slide="hero"]')!;
    const from = hero.getBoundingClientRect().bottom + scrollY;
    const to = main.getBoundingClientRect().bottom + scrollY;
    const spans: [number, number][] = [];
    const add = (r: DOMRect) => {
      if (r.width > 0 && r.height > 0) spans.push([r.top + scrollY, r.bottom + scrollY]);
    };
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) add(r);
        continue;
      }
      const el = node as Element;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || el.closest('.sr-only')) continue;
      // Drawn things: pictures, controls, and boxes with a visible edge or fill (cards, hairlines, chips).
      const drawn =
        /^(IMG|SVG|INPUT|BUTTON|SELECT|TEXTAREA)$/i.test(el.tagName) ||
        ['Top', 'Bottom', 'Left', 'Right'].some(
          (side) =>
            parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 &&
            style.getPropertyValue(`border-${side.toLowerCase()}-style`) !== 'none',
        ) ||
        style.backgroundColor !== 'rgba(0, 0, 0, 0)';
      // A chapter's own hairline is not counted: a band either side of it still reads as empty.
      if (drawn && !el.matches('[data-home-slide]')) add(el.getBoundingClientRect());
    }
    spans.sort((a, b) => a[0] - b[0]);
    let reach = from;
    let widest = { size: 0, at: from };
    for (const [top, bottom] of spans) {
      if (bottom <= from || top >= to) continue;
      if (top - reach > widest.size) widest = { size: top - reach, at: reach };
      reach = Math.max(reach, bottom);
    }
    if (to - reach > widest.size) widest = { size: to - reach, at: reach };
    return widest;
  });
}

for (const { width, height, band, margin } of SIZES) {
  for (const prefix of ['', '/lv', '/ru'] as const)
    test(`${prefix || '/'} at ${width}px: no empty band over ${band}px between the blocks, every heading at the left edge`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`${prefix}/`);
      await page.waitForLoadState('networkidle');
      await fontsReady(page);

      const widest = await emptyBands(page);
      expect(widest.size, `empty band at ${Math.round(widest.at)}px`).toBeLessThanOrEqual(band);

      // Hairlines between the chapters stay.
      const ruled = await page
        .locator('[data-home-slide]:not([data-home-slide="hero"])')
        .evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopWidth));
      expect(ruled.length).toBeGreaterThanOrEqual(6);
      for (const w of ruled) expect(parseFloat(w)).toBeGreaterThan(0);

      // Each block's visible heading starts at the content's left edge: 20px from a phone's side, the page's 32px
      // gutter on a computer (the page is 1440 wide at most).
      const lefts = await page.locator('[data-home-slide] h2:not(.sr-only)').evaluateAll((els) =>
        els.map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return { text: el.textContent, left: range.getBoundingClientRect().left };
        }),
      );
      expect(lefts.length).toBeGreaterThanOrEqual(6);
      for (const { text, left } of lefts) expect(Math.abs(left - margin), `${text}`).toBeLessThanOrEqual(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });

  test(`at ${width}px the YOYO wordmark is the page's largest paint`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await fontsReady(page);
    const lcp = await page.evaluate(
      () =>
        new Promise<string>((done) => {
          new PerformanceObserver((list) => {
            const entries = list.getEntries() as (PerformanceEntry & { element?: Element | null })[];
            const last = entries.at(-1)?.element;
            done(
              last?.closest('[data-hero-wordmark]') ? 'wordmark' : (last?.outerHTML.slice(0, 120) ?? 'none'),
            );
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        }),
    );
    expect(lcp).toBe('wordmark');
  });
}
