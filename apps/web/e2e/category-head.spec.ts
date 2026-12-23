import { expect, test } from '@playwright/test';
import { asOwnVisitor, registerByApi } from './support/accounts';
import { categoryBySlug, publishListing, uniqueWord } from './support/catalog';

/**
 * The head of a category page beside its map: the title with its count and the trust line are never printed over
 * each other, and the title stays inside its column. Measured on the drawn text, not on the title's box:
 * a title too long for its box runs out of it. The map, and so the narrow column, is there only when the category
 * has items, so every category here gets some; hyphenated names and a two-digit count are the hard cases.
 *
 * The row of subcategories under it scrolls sideways: the chosen one is always whole in sight, and beside the map
 * the row ends with its column instead of running up to the map's frame.
 */
const ITEMS: Record<string, number> = {
  'drills-drivers': 1,
  cameras: 1,
  'game-consoles': 1,
  'robot-mowers': 1,
  'action-cameras': 1,
  'car-seats-carriers': 1,
  sup: 1,
  'walkie-talkies': 10,
};
const SLUGS = ['tools', 'electronics', 'photo-video', ...Object.keys(ITEMS)];
const WIDTHS = [390, 1024, 1280, 1400, 1440, 1536];

test('the category title and the trust line never overlap', async ({
  page,
  context,
  browser,
  baseURL,
  request,
}) => {
  test.setTimeout(180_000);
  await asOwnVisitor(context);
  // An owner of this spec's own: new listings are limited per person, and the shared owner's are for the others.
  const own = await browser.newContext({ baseURL });
  await asOwnVisitor(own);
  await registerByApi(own.request, { name: 'Zane Liepa' });
  const { user } = (await (await own.request.get('/api/v1/me')).json()) as { user: { id: string } };
  const owner = { request: own.request, id: user.id };
  for (const [categorySlug, count] of Object.entries(ITEMS))
    for (let at = 0; at < count; at++)
      await publishListing(browser, { title: `Head ${uniqueWord('row')}`, categorySlug, owner });

  const faults: string[] = [];
  for (const slug of SLUGS) {
    const { slugs } = await categoryBySlug(request, slug);
    for (const lang of ['en', 'lv', 'ru'] as const) {
      await page.goto(`${lang === 'en' ? '' : `/${lang}`}/c/${slugs[lang] ?? slug}`);
      await expect(page.locator('main [data-title-count]')).toBeVisible();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const { covered, out, hidden, late } = await page.evaluate(async () => {
          // The row finds its new end on the next frame after the window changed.
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const drawn = (element: Element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return range.getBoundingClientRect();
          };
          const title = drawn(document.querySelector('main h1')!);
          const line = drawn(document.querySelector('[data-trust-line]')!);
          const head = document.querySelector('main header')!.getBoundingClientRect();
          const x = Math.min(title.right, line.right) - Math.max(title.left, line.left);
          const y = Math.min(title.bottom, line.bottom) - Math.max(title.top, line.top);
          const chosen = document.querySelector('main header nav ul [aria-current="page"]');
          const row = document.querySelector('main header nav ul')!.getBoundingClientRect();
          const chip = chosen?.getBoundingClientRect();
          return {
            covered: x > 0 && y > 0 ? Math.round(x) : 0,
            out: Math.round(Math.max(title.right, line.right) - head.right),
            hidden: chip ? Math.round(Math.max(chip.right - row.right, row.left - chip.left)) : 0,
            late: innerWidth >= 1024 ? Math.round(row.right - head.right) : 0,
          };
        });
        if (hidden > 0)
          faults.push(`${lang} ${slug} at ${width}: ${hidden}px of the chosen subcategory unseen`);
        if (late > 1) faults.push(`${lang} ${slug} at ${width}: the row runs ${late}px past its column`);
        if (covered > 0 || out > 1)
          faults.push(`${lang} ${slug} at ${width}: overlap ${covered}px, past the column ${out}px`);
      }
    }
  }
  await own.close();
  expect(faults).toEqual([]);
});
