import AxeBuilder from '@axe-core/playwright';
import { WEB_URL } from '../playwright.config';
import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { animationsDone, overflows } from './support/layout';

/**
 * The language control is one compact pill (EN / LV / RU) at every width that opens a small menu of
 * the three languages: it fits a 320px phone in both themes, animates in and out (scale and fade from
 * the pill, 180–250 ms, none with reduced motion), and works with the keyboard, a mouse and touch.
 */
const MESSAGES = { en, lv, ru } as const;
type Lang = keyof typeof MESSAGES;

const pill = (page: Page, lang: Lang = 'en') =>
  page
    .locator('[data-site-header]')
    .getByRole('button', { name: new RegExp(`^${MESSAGES[lang].language.label}: `) });
const menu = (page: Page) => page.locator('[data-site-header]').getByRole('menu');

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.context().addCookies([{ name: 'yoyo-theme', value: theme, url: WEB_URL }]);
}

/** Durations of the animations running on the menu right now. */
const menuAnimations = (page: Page) =>
  menu(page).evaluate((el) => el.getAnimations().map((a) => Number(a.effect?.getTiming().duration)));

type AnimationLog = { menuAnimations: number[] };

/**
 * Records the duration of every animation started on the menu from now on. Reading the running
 * animations afterwards races them on a busy machine: the 180 ms close can be over (and the menu
 * hidden) before the test looks.
 */
const recordMenuAnimations = (page: Page) =>
  page.evaluate(() => {
    const log = window as unknown as AnimationLog;
    log.menuAnimations = [];
    const original = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      if (this.matches('[data-site-header] [role="menu"]')) {
        const timing = args[1];
        log.menuAnimations.push(Number(typeof timing === 'number' ? timing : timing?.duration));
      }
      return original.apply(this, args);
    };
  });

/** The durations recorded since the last call. */
const takeMenuAnimations = (page: Page) =>
  page.evaluate(() => {
    const log = window as unknown as AnimationLog;
    const taken = log.menuAnimations;
    log.menuAnimations = [];
    return taken;
  });

/**
 * On a phone the header has no language pill: the three languages are a row of links in the phone menu
 * (owner, 2026-12-10: the phone bar is the mark, search, Lend an item and the menu).
 */
const openPhoneMenu = async (page: Page, lang: Lang = 'en') => {
  await page
    .locator('[data-site-header]')
    .getByRole('button', { name: MESSAGES[lang].header.openMenu, exact: true })
    .click();
  const dialog = page.locator('[data-phone-menu]');
  await expect(dialog).toBeVisible();
  return dialog;
};
const phoneLanguages = (page: Page, lang: Lang = 'en') =>
  page.locator('[data-phone-menu]').getByRole('navigation', { name: MESSAGES[lang].language.label });

test.describe('at 320px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const theme of ['light', 'dark'] as const) {
    for (const lang of ['en', 'lv', 'ru'] as const) {
      test(`${lang}, ${theme}: the phone menu's languages stay on the screen`, async ({ page }) => {
        await setTheme(page, theme);
        await page.goto(lang === 'en' ? '/forgot-password' : `/${lang}/forgot-password`);
        // No language pill in the phone bar.
        await expect(pill(page, lang)).toBeHidden();

        await openPhoneMenu(page, lang);
        const row = phoneLanguages(page, lang);
        await expect(row.getByRole('link')).toHaveCount(3);
        await expect(row.getByRole('link', { name: new RegExp(`, ${lang}$`) })).toHaveAttribute(
          'aria-current',
          'true',
        );
        for (const link of await row.getByRole('link').all()) {
          const box = (await link.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(40); // a touch target
          expect(box.x).toBeGreaterThanOrEqual(8);
          expect(box.x + box.width).toBeLessThanOrEqual(320 - 8);
        }
        expect(await overflows(page)).toEqual([]);

        await animationsDone(page);
        const axe = await new AxeBuilder({ page }).include('[data-phone-menu]').analyze();
        expect(axe.violations).toEqual([]);
      });
    }
  }
});

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the header shows a small pill, not a wide segmented control', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(pill(page)).toBeVisible();
    expect((await pill(page).boundingBox())!.width).toBeLessThanOrEqual(96);
    await expect(page.locator('[data-site-header]').getByRole('menuitemradio')).toHaveCount(0);
    // The links are in the HTML (crawlers, before hydration): hreflang and lang, never prefetched.
    // The language items are links (the country menu beside it has buttons).
    const links = page.locator('[data-site-header] a[role="menuitemradio"]');
    await expect(links).toHaveCount(3);
    for (const [index, lang] of (['en', 'lv', 'ru'] as const).entries()) {
      await expect(links.nth(index)).toHaveAttribute('hreflang', lang);
      await expect(links.nth(index)).toHaveAttribute('lang', lang);
    }
  });

  test('the menu scales and fades in from the pill and out again', async ({ page }) => {
    await page.goto('/forgot-password');
    await recordMenuAnimations(page);
    await pill(page).click();
    await expect(menu(page)).toBeVisible();
    const opening = await takeMenuAnimations(page);
    expect(opening).toHaveLength(1);
    expect(opening[0]).toBeGreaterThanOrEqual(180);
    expect(opening[0]).toBeLessThanOrEqual(250);
    await page.mouse.click(1000, 600);
    await expect(pill(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(menu(page)).toBeHidden();
    const closing = await takeMenuAnimations(page);
    expect(closing).toHaveLength(1);
    expect(closing[0]).toBeGreaterThanOrEqual(180);
    expect(closing[0]).toBeLessThanOrEqual(250);
  });

  test('with reduced motion it opens and closes at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/forgot-password');
    await pill(page).click();
    await expect(menu(page)).toBeVisible();
    expect(await menuAnimations(page)).toEqual([]);
  });

  test('keyboard: open, arrows, type-ahead, Escape back on the pill, Enter switches', async ({ page }) => {
    await page.goto('/forgot-password?next=%2Fsettings');
    await pill(page).focus();
    await page.keyboard.press('Enter');
    await expect(menu(page).getByRole('menuitemradio', { name: 'English' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu(page).getByRole('menuitemradio', { name: 'Latviešu' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(menu(page).getByRole('menuitemradio', { name: 'Русский' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(pill(page)).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.type('l');
    await expect(menu(page).getByRole('menuitemradio', { name: 'Latviešu' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/lv\/forgot-password\?next=%2Fsettings$/);
    await expect(pill(page, 'lv')).toBeFocused();
  });
});

test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });

  test('a tap opens the menu, a tap on the shade closes it, a tap on a language switches', async ({
    page,
  }) => {
    await page.goto('/ru/forgot-password');
    const dialog = await openPhoneMenu(page, 'ru');
    // The shade below the menu card (the backdrop reports the dialog itself as the target).
    const card = (await dialog.boundingBox())!;
    expect(card.y + card.height).toBeLessThan(800 - 40);
    await page.touchscreen.tap(195, 800 - 20);
    await expect(dialog).toBeHidden();

    await openPhoneMenu(page, 'ru');
    await phoneLanguages(page, 'ru').getByRole('link', { name: 'English, en' }).tap();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});
