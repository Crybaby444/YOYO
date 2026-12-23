import { expect, test, type Locator, type Page } from '@playwright/test';
import lv from '../messages/lv.json' with { type: 'json' };
import { asOwnVisitor } from './support/accounts';
import { publishListing, uniqueWord } from './support/catalog';

/** The names of the days stand over the middle of their columns, and Latvian has seven different ones. */
const LV = ['Pr', 'Ot', 'Tr', 'Ce', 'Pk', 'Se', 'Sv'];

/** The drawn words against the days under them: how far each name is from the middle of its column. */
const offsets = (table: Locator) =>
  table.evaluate((table) => {
    const middle = (box: DOMRect) => box.left + box.width / 2;
    const row = [...table.querySelectorAll('tbody tr')].find(
      (tr) => tr.querySelectorAll('button').length === 7,
    )!;
    const days = [...row.querySelectorAll('button')].map((button) => middle(button.getBoundingClientRect()));
    return [...table.querySelectorAll('thead th')].map((th, i) => {
      const range = document.createRange();
      range.selectNodeContents(th);
      return Math.abs(middle(range.getBoundingClientRect()) - days[i]!);
    });
  });

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

for (const width of [1440, 1024, 390]) {
  test(`at ${width}: the dates filter and the booking calendar`, async ({ page, browser }) => {
    const item = await publishListing(browser, { title: `Tent ${uniqueWord('days')}` });
    await page.setViewportSize({ width, height: 900 });

    const calendars: [string, (page: Page) => Locator][] = [
      [
        '/lv/search',
        (p) =>
          p
            .locator('[data-filter-bar]')
            .getByRole('button', { name: lv.catalog.filters.short.dates })
            .first(),
      ],
      [
        `/lv/listings/${item.id}-${item.slug}`,
        (p) => p.locator('[data-booking-panel] [data-open-calendar="from"]'),
      ],
    ];
    for (const [path, opener] of calendars) {
      await page.goto(path);
      await opener(page).click();
      const table = page.getByRole('grid').first();
      await expect(table.locator('thead th')).toHaveText(LV);
      const far = await offsets(table);
      expect(Math.max(...far), `${path}: ${far.map(Math.round)}`).toBeLessThanOrEqual(1.5);
    }
  });
}
