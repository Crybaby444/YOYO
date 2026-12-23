import { expect, test } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';

test.describe('home page in three languages', () => {
  test('English is served without a prefix', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1, name: en.market.hero.title })).toBeVisible();
  });

  test('Latvian is served at /lv', async ({ page }) => {
    await page.goto('/lv');
    await expect(page.locator('html')).toHaveAttribute('lang', 'lv');
    await expect(page.getByRole('heading', { level: 1, name: lv.market.hero.title })).toBeVisible();
  });

  test('Russian is served at /ru', async ({ page }) => {
    await page.goto('/ru');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.getByRole('heading', { level: 1, name: ru.market.hero.title })).toBeVisible();
  });

  test('the language switcher moves between locales', async ({ page }) => {
    await page.goto('/faq');
    const header = page.getByRole('banner');
    await header.getByRole('button', { name: /^Language: English/ }).click();
    await header.getByRole('menuitemradio', { name: 'Русский' }).click();
    await expect(page).toHaveURL(/\/ru\/faq$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await header.getByRole('button', { name: /^Язык: Русский/ }).click();
    await header.getByRole('menuitemradio', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('unknown or wrong-case locale prefixes', () => {
  for (const bad of ['/de', '/xx/catalog']) {
    test(`${bad} answers a styled 404, not a crash or a stray page`, async ({ page }) => {
      const res = await page.goto(bad);
      expect(res?.status()).toBe(404);
      await expect(page.getByRole('heading', { name: en.notFound.title })).toBeVisible();
      await expect(page.getByRole('link', { name: en.notFound.back })).toBeVisible();
    });
  }

  test('/LV redirects to the canonical lowercase /lv instead of a stray page', async ({ page }) => {
    const res = await page.goto('/LV');
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(/\/lv$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'lv');
    await expect(page.getByRole('heading', { level: 1, name: lv.market.hero.title })).toBeVisible();
  });
});

test.describe('site footer', () => {
  test('repeats no language list: on a phone a signed-in person finds the languages in the menu', async ({
    page,
    context,
  }) => {
    await asOwnVisitor(context);
    await registerByApi(page.request);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/terms');
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Latviešu' })).toHaveCount(0);
    // A phone website has no tab bar (owner, 2026-12-10): the header's menu holds the languages.
    await page.getByRole('button', { name: new RegExp(`^${en.header.openMenu}`) }).click();
    const menu = page.getByRole('dialog', { name: en.header.menu });
    await menu
      .getByRole('navigation', { name: en.language.label })
      .getByRole('link', { name: 'Latviešu' })
      .click();
    await expect(page).toHaveURL(/\/lv\/terms$/);
  });
});

/**
 * One ground per theme on the home (owner, 2026-12-14/15): cream
 * #f4f1e6 in light, #0b0e19 in dark, from the hero to the footer. Blocks are set off by hairlines, not by a
 * second shade; the calculator's result stands on the ground with a hairline between it and the choices, its
 * figure as large as before, and the only filled thing in the calculator is "Lend an item", the accent.
 */
const THEMES = [
  { scheme: 'light', ground: 'rgb(244, 241, 230)', type: 'rgb(10, 11, 14)' },
  { scheme: 'dark', ground: 'rgb(11, 14, 25)', type: 'rgb(244, 241, 230)' },
] as const;

for (const { scheme, ground, type } of THEMES)
  test.describe(`the home in the ${scheme} theme`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });

    for (const [width, height, figure] of [
      [390, 844, '104px'],
      [1440, 900, '176px'],
    ] as const)
      test(`at ${width}px has one ground from the hero to the footer, and the calculator's result on it`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height });
        await page.goto('/');
        await page.locator('[data-lend-card]').scrollIntoViewIfNeeded();
        await expect(page.locator('[data-lend-month]')).toHaveText('€120');

        const seen = await page.evaluate(() => {
          const TRANSPARENT = 'rgba(0, 0, 0, 0)';
          /** The colour seen behind an element: its own fill, or the first filled box under it. */
          const painted = (el: Element | null): string => {
            for (let at = el; at; at = at.parentElement) {
              const bg = getComputedStyle(at).backgroundColor;
              if (bg !== TRANSPARENT) return bg;
            }
            return TRANSPARENT;
          };
          const named = (selector: string) =>
            [...document.querySelectorAll(selector)].map((el) => ({
              what: selector,
              own: getComputedStyle(el).backgroundColor,
              painted: painted(el),
            }));
          // Every opaque fill in the main part and the footer: what it is and its colour.
          const fills = [...document.querySelectorAll('main *, [data-site-footer], [data-site-footer] *')]
            .filter((el) => {
              const bg = getComputedStyle(el).backgroundColor;
              const alpha = bg.startsWith('rgba') ? Number(bg.split(',')[3]!.replace(')', '')) : 1;
              const box = el.getBoundingClientRect();
              return alpha === 1 && box.width > 0 && box.height > 0;
            })
            .map((el) => ({
              what: `${el.tagName.toLowerCase()} ${(el.textContent ?? '').trim().slice(0, 30)}`,
              bg: getComputedStyle(el).backgroundColor,
            }));
          const result = document.querySelector('[data-lend-result]')!;
          const style = getComputedStyle(result);
          // The calculator's filled "Lend an item" (the hero's own is outlined).
          const lend = document.querySelector('[data-home-slide="earn"] a[href="/listings/new"]')!;
          return {
            body: getComputedStyle(document.body).backgroundColor,
            blocks: [
              ...named('[data-home-slide]'),
              ...named('[data-lend-card]'),
              ...named('[data-lend-result]'),
              ...named('[data-lend-inputs]'),
              ...named('[data-lend-end]'),
              ...named('[data-hero-search] form > div'),
              ...named('[data-site-footer]'),
            ],
            fills,
            divider: [
              style.borderTopWidth,
              style.borderRightWidth,
              style.borderBottomWidth,
              style.borderLeftWidth,
            ]
              .map((w, i) => ({
                w: parseFloat(w),
                colour: [
                  style.borderTopColor,
                  style.borderRightColor,
                  style.borderBottomColor,
                  style.borderLeftColor,
                ][i]!,
              }))
              .filter(({ w }) => w >= 1),
            figure: getComputedStyle(document.querySelector('[data-lend-month]')!).fontSize,
            figureColour: getComputedStyle(document.querySelector('[data-lend-month]')!).color,
            lend: { bg: getComputedStyle(lend).backgroundColor, fg: getComputedStyle(lend).color },
            footerTop: parseFloat(
              getComputedStyle(document.querySelector('[data-site-footer]')!).borderTopWidth,
            ),
          };
        });

        expect(seen.body).toBe(ground);
        // 1. Every block of the home, the calculator, its parts and the footer stand on the one ground.
        expect(seen.blocks.length).toBeGreaterThanOrEqual(8);
        for (const block of seen.blocks) {
          expect(block.painted, block.what).toBe(ground);
          expect([ground, 'rgba(0, 0, 0, 0)'], block.what).toContain(block.own);
        }
        // Nothing in the main part or the footer is filled with anything but the ground or the accent (the type colour).
        expect(seen.fills.filter((f) => f.bg !== ground && f.bg !== type)).toEqual([]);
        // 2. The result: no block, a hairline between it and the choices (below it on a phone, left of it on a
        // computer), the figure in the type colour at its full size, "Lend an item" the filled accent.
        expect(seen.divider).toHaveLength(1);
        expect(seen.divider[0]!.colour).not.toBe(ground);
        expect(seen.figure).toBe(figure);
        expect(seen.figureColour).toBe(type);
        expect(seen.lend).toEqual({ bg: type, fg: ground });
        // The footer: on the ground, under a hairline.
        expect(seen.footerTop).toBeGreaterThanOrEqual(1);
      });
  });
