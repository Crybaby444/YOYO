import { expect, test } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };

/**
 * The home has no search box of its own any more (owner, 2026-12-18): the first screen is the
 * still YOYO wordmark, "Find a thing" and "Lend an item". The search is the header's: its field on a computer,
 * its magnifier on a phone, reachable from the home's first paint.
 */
const HOMES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;

for (const { locale, prefix, m } of HOMES) {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    test(`${locale} at ${width}px: the hero has no search, and the header's search is right there`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`${prefix}/`);
      const hero = page.locator('[data-home-slide="hero"]');
      await expect(hero.getByRole('heading', { level: 1, name: m.market.hero.title })).toBeVisible();
      // Nothing of the old box: no search landmark, field, Where, When or "Popular now".
      await expect(page.getByRole('main').getByRole('search')).toHaveCount(0);
      await expect(
        hero.locator('input, [role="combobox"], [data-hero-search], [data-popular-now]'),
      ).toHaveCount(0);
      await expect(page.getByRole('main').getByText('Popular now', { exact: true })).toHaveCount(0);
      // "Find a thing" is the hero's way to the search.
      await expect(hero.getByRole('link', { name: m.market.hero.find })).toHaveAttribute(
        'href',
        `${prefix}/search`,
      );

      const banner = page.getByRole('banner');
      const field = banner.getByRole('combobox', { name: m.nav.search });
      if (width >= 1024) {
        await expect(field).toBeVisible();
      } else {
        await banner.getByRole('button', { name: m.nav.search }).click();
        await expect(field).toBeFocused();
      }
      await field.fill('drill');
      await field.press('Enter');
      await expect(page).toHaveURL(new RegExp(`${prefix}/search\\?q=drill$`));
    });
  }
}

test('on a phone the suggestions take the whole width of the bar, not of the short field', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/how-it-works');
  await page.locator('[data-search-button]').click();
  await page.getByRole('banner').getByRole('combobox').fill('drill');
  const list = page.getByRole('listbox');
  await expect(list.getByRole('option').first()).toBeVisible();
  // The laid-out width (the picture grows for a moment as the list pops in), less the frame's own 8px padding
  // and 1px line on each side.
  const width = (el: HTMLElement | SVGElement) => (el as HTMLElement).offsetWidth;
  expect(await list.evaluate(width)).toBeGreaterThanOrEqual(
    (await page.locator('[data-header-capsule]').evaluate(width)) - 24,
  );
});
