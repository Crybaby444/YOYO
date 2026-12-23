import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, registerByApi, signInWithForm } from './support/accounts';
import { animationsDone } from './support/layout';
import { PHONE } from './support/phone';

/**
 * The home's calculator (owner, 2026-12-11, 2026-12-14 and
 * 2026-12-15): a price field with − and + that starts at €30, and a month's calendar on which the visitor taps the
 * days the thing is out (two weekends chosen on arrival); the month, the year at this pace, and the way to lend.
 * No row of example things and no named paces.
 */

const LANGUAGES = [
  { locale: 'en', prefix: '', t: en.market.lend },
  { locale: 'lv', prefix: '/lv', t: lv.market.lend },
  { locale: 'ru', prefix: '/ru', t: ru.market.lend },
] as const;

const block = (page: Page) => page.locator('[data-home-slide="earn"]');
const card = (page: Page) => page.locator('[data-lend-card]');
const figure = (page: Page) => page.locator('[data-lend-month]');
const yearLine = (page: Page) => page.locator('[data-lend-year]');
/** Text as a person reads it: the no-break spaces of LV and RU amounts as plain spaces. */
const plain = (text: string | null) => (text ?? '').replace(/[\s  ]+/g, ' ').trim();

const days = (page: Page) => page.locator('[data-lend-days]');
const count = (page: Page) => page.locator('[data-lend-count]');
/** A day of the model month by its number (the visible digit; its name is the weekday and the number). */
const day = (page: Page, n: number) => page.locator(`[data-lend-day="${n}"]`);
/** The numbers of the chosen days, as the page holds them. */
const chosen = (page: Page) =>
  days(page)
    .locator('button[aria-pressed="true"]')
    .evaluateAll((all) => all.map((b) => Number(b.textContent)));

/** Taps days as a person does, and checks each one turned over. */
async function tap(page: Page, ...numbers: number[]) {
  for (const n of numbers) {
    const was = await day(page, n).getAttribute('aria-pressed');
    await day(page, n).click();
    await expect(day(page, n)).toHaveAttribute('aria-pressed', was === 'true' ? 'false' : 'true');
  }
}

async function open(page: Page, prefix: string) {
  await page.goto(`${prefix}/`);
  await block(page).scrollIntoViewIfNeeded();
  await expect(card(page)).toBeVisible();
}

test.describe('the lend calculator', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const { locale, prefix, t } of LANGUAGES) {
    test(`in ${locale} it starts at 30 a day out two weekends: 120 a month, 1 440 a year`, async ({
      page,
    }) => {
      await open(page, prefix);
      await expect(page.getByRole('group', { name: t.days })).toBeVisible();
      expect(await chosen(page)).toEqual([6, 7, 20, 21]);
      await expect(count(page)).toHaveText(
        { en: '4 days a month', lv: '4 dienas mēnesī', ru: '4 дня в месяц' }[locale],
      );
      await expect(page.getByRole('textbox', { name: t.price })).toHaveValue('30');
      const [month, year] = locale === 'en' ? ['€120', '€1,440'] : ['120 €', '1 440 €'];
      expect(plain(await figure(page).textContent())).toBe(month);
      expect(plain(await yearLine(page).textContent())).toContain(year);
    });
  }

  test('€6 a day out every weekend (8 days) brings €48 a month and €576 a year; a typed 25 recounts', async ({
    page,
  }) => {
    const t = en.market.lend;
    await open(page, '');
    await page.getByRole('textbox', { name: t.price }).fill('6');
    await tap(page, 13, 14, 27, 28);
    await expect(count(page)).toHaveText('8 days a month');
    await expect(page.getByRole('textbox', { name: t.price })).toHaveValue('6');
    await expect(figure(page)).toHaveText('€48');
    await expect(yearLine(page)).toContainText('€576');

    await page.getByRole('textbox', { name: t.price }).fill('25');
    await expect(figure(page)).toHaveText('€200');
    await expect(yearLine(page)).toContainText('€2,400');
  });

  test('the price: − and + move it by one and stop at 1 and 500; anything typed ends as a valid price', async ({
    page,
  }) => {
    const t = en.market.lend;
    await open(page, '');
    const field = page.getByRole('textbox', { name: t.price });
    const less = page.getByRole('button', { name: t.less });
    const more = page.getByRole('button', { name: t.more });
    await more.click();
    await expect(field).toHaveValue('31');
    await less.click();
    await less.click();
    await expect(field).toHaveValue('29');

    await field.fill('1');
    await expect(less).toBeDisabled();
    await expect(more).toBeEnabled();
    await field.fill('500');
    await expect(more).toBeDisabled();
    await expect(less).toBeEnabled();

    for (const [typed, settled] of [
      ['', '500'],
      ['0', '1'],
      ['900', '500'],
      ['abc', '500'],
    ] as const) {
      await field.fill('500');
      await field.fill(typed);
      await field.blur();
      await expect(field, `“${typed}”`).toHaveValue(settled);
    }
    // No slider anywhere on the page.
    await expect(page.locator('input[type="range"]')).toHaveCount(0);
  });

  test('works by keyboard alone: Tab reaches every control, arrows move on the month, focus shows, the button lends', async ({
    page,
  }) => {
    const t = en.market.lend;
    await open(page, '');
    const less = page.getByRole('button', { name: t.less });
    await less.focus();
    const ring = async () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const style = getComputedStyle(el);
        return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
      });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    // The price is the first stop: −, the field, + (focus on the field draws the ring around the whole control),
    // then the month (one stop: the first chosen day), then Clear.
    await expect(less).toBeFocused();
    expect(await ring()).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('textbox', { name: t.price })).toHaveValue('29');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox', { name: t.price })).toBeFocused();
    expect(
      await page.locator('[data-stepper]').evaluate((el) => getComputedStyle(el).outlineStyle !== 'none'),
    ).toBe(true);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: t.more })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Saturday 6, chosen' })).toBeFocused();
    expect(await ring()).toBe(true);
    // A week down, then Space: Saturday 13 is chosen (5 days × €29 = €145).
    await page.keyboard.press('ArrowDown');
    await expect(day(page, 13)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Saturday 13, chosen' })).toBeFocused();
    await expect(figure(page)).toHaveText('€145');
    // A day on, Enter: Sunday 14 too (6 × €29 = €174). Enter again turns it back.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(day(page, 14)).toHaveAttribute('aria-pressed', 'true');
    await expect(figure(page)).toHaveText('€174');
    await page.keyboard.press('Enter');
    await expect(figure(page)).toHaveText('€145');
    await page.keyboard.press('Enter');
    // Home and End keep to the week; the month is one Tab stop, so Tab goes on to Clear.
    await page.keyboard.press('Home');
    await expect(day(page, 8)).toBeFocused();
    await page.keyboard.press('End');
    await expect(day(page, 14)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: t.clear })).toBeFocused();
    expect(await ring()).toBe(true);

    await page.keyboard.press('Tab');
    const lend = block(page).getByRole('link', { name: t.cta });
    await expect(lend).toBeFocused();
    expect(await ring()).toBe(true);
    await page.keyboard.press('Enter');
    // A guest goes through sign-in on the way.
    await expect(page).toHaveURL(/\/login\?next=%2Flistings%2Fnew$/);
  });

  test('a guest who signs in on the way arrives at the listing builder', async ({ page, context }) => {
    await asOwnVisitor(context);
    const { email, password } = await registerByApi(page.request);
    await context.clearCookies();
    await open(page, '');
    await block(page).getByRole('link', { name: en.market.lend.cta }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Flistings%2Fnew$/);
    await signInWithForm(page, email, password, en.auth.login.submit);
    await expect(page).toHaveURL(/\/listings\/new$/);
  });

  /** Every control in the card with its drawn size; a day of the month is marked as one. */
  const controls = (page: Page) =>
    card(page).evaluate((root) =>
      [...root.querySelectorAll('button, input[type="text"], a')].map((el) => {
        const box = el.getBoundingClientRect();
        return {
          what: el.getAttribute('aria-label') || el.textContent?.trim(),
          day: el.hasAttribute('data-lend-day'),
          w: box.width,
          h: box.height,
        };
      }),
    );

  /*
   * 7 × 44 = 308px does not fit inside the page's 20px phone margins at 320px (280px), so below 640px the
   * card runs to the screen's edges (a band between two hairlines) and the month with it: a day is 320 / 7 ≈ 45px.
   */
  for (const theme of ['light', 'dark'] as const)
    test.describe(`in the ${theme} theme`, () => {
      test.use({ ...PHONE, colorScheme: theme });
      for (const { locale, prefix } of LANGUAGES)
        for (const width of [320, 360, 390])
          test(`in ${locale} at ${width}px every control, each day of the month included, is at least 44 × 44, and nothing scrolls sideways`, async ({
            page,
          }) => {
            await page.setViewportSize({ width, height: 844 });
            await open(page, prefix);
            const all = await controls(page);
            expect(all.filter((c) => c.day)).toHaveLength(30);
            expect(all.filter((c) => c.w < 44 || c.h < 44)).toEqual([]);
            const grid = (await page.locator('[data-lend-month-grid]').boundingBox())!;
            const box = (await card(page).boundingBox())!;
            // The month runs to the card's sides, and the card to the screen's.
            expect(grid.width).toBeGreaterThanOrEqual(box.width - 2.5);
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
            expect(box.width).toBeGreaterThanOrEqual(width - 1);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
              width,
            );
          });
    });

  test('a drag paints every day between its ends the way the first day went; dragging back over chosen days clears them', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '');
    const centre = async (n: number) => {
      const b = (await day(page, n).boundingBox())!;
      return [b.x + b.width / 2, b.y + b.height / 2] as const;
    };
    await page.mouse.move(...(await centre(1)));
    await page.mouse.down();
    for (const n of [2, 3, 4, 5]) await page.mouse.move(...(await centre(n)), { steps: 3 });
    await page.mouse.up();
    expect(await chosen(page)).toEqual([1, 2, 3, 4, 5, 6, 7, 20, 21]);
    await expect(count(page)).toHaveText('9 days a month');
    await expect(figure(page)).toHaveText('€270');
    // From a chosen day the drag takes days away: 6 → 21 (down two weeks).
    await page.mouse.move(...(await centre(6)));
    await page.mouse.down();
    await page.mouse.move(...(await centre(13)), { steps: 3 });
    await page.mouse.move(...(await centre(21)), { steps: 3 });
    await page.mouse.up();
    expect(await chosen(page)).toEqual([1, 2, 3, 4, 5]);
    await expect(figure(page)).toHaveText('€150');
    // A plain click after a drag still turns one day over.
    await tap(page, 30);
    expect(await chosen(page)).toEqual([1, 2, 3, 4, 5, 30]);
  });

  test('Clear takes every day away: €0, and Clear waits until a day is chosen again', async ({ page }) => {
    const t = en.market.lend;
    await open(page, '');
    const clear = page.getByRole('button', { name: t.clear });
    await clear.click();
    expect(await chosen(page)).toEqual([]);
    await expect(count(page)).toHaveText('No days chosen');
    await expect(figure(page)).toHaveText('€0');
    await expect(yearLine(page)).toContainText('€0');
    await expect(clear).toBeDisabled();
    await tap(page, 12);
    await expect(figure(page)).toHaveText('€30');
    await expect(clear).toBeEnabled();
  });

  for (const { locale, prefix } of LANGUAGES) {
    test(`in ${locale} at 390 × 844 the result comes first and the card is at most 800px high`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, prefix);
      const result = (await page.locator('[data-lend-result]').boundingBox())!;
      const inputs = (await page.locator('[data-lend-inputs]').boundingBox())!;
      expect(result.y + result.height).toBeLessThanOrEqual(inputs.y + 1);
      expect((await card(page).boundingBox())!.height).toBeLessThanOrEqual(800);
    });

    test(`in ${locale} at 1440 × 900 the heading and the card fit one screen`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, prefix);
      const top = (await page.locator('#home-lend').boundingBox())!.y;
      const box = (await card(page).boundingBox())!;
      expect(box.y + box.height - top).toBeLessThanOrEqual(900);
      // Choices on the left, the result on the right.
      const result = (await page.locator('[data-lend-result]').boundingBox())!;
      const inputs = (await page.locator('[data-lend-inputs]').boundingBox())!;
      expect(result.x).toBeGreaterThan(inputs.x + inputs.width - 1);
    });

    test(`in ${locale} at 320px the largest month (€500, all 30 days) fits`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await open(page, prefix);
      const t = LANGUAGES.find((l) => l.locale === locale)!.t;
      await page.getByRole('textbox', { name: t.price }).fill('500');
      for (let n = 1; n <= 30; n++)
        if ((await day(page, n).getAttribute('aria-pressed')) === 'false') await tap(page, n);
      expect(await chosen(page)).toHaveLength(30);
      await expect(figure(page)).toContainText('15');
      expect(plain(await figure(page).textContent())).toBe(locale === 'en' ? '€15,000' : '15 000 €');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      // Nothing in the card is wider than the card or cut inside it.
      const cut = await card(page).evaluate((root) => {
        const edge = root.getBoundingClientRect();
        return [...root.querySelectorAll<HTMLElement>('*')]
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return (
              // Words kept for screen readers only (a 1px box) are not drawn.
              box.width > 1 &&
              (box.left < edge.left - 0.5 ||
                box.right > edge.right + 0.5 ||
                el.scrollWidth > el.clientWidth + 1)
            );
          })
          .map((el) => el.outerHTML.slice(0, 80));
      });
      expect(cut).toEqual([]);
    });
  }

  for (const { locale, prefix, t } of LANGUAGES)
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [1440, 900],
    ] as const)
      test(`in ${locale} at ${width}px the month is tapped and keyed, the result follows, nothing else to choose`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height });
        await open(page, prefix);
        // One group of choices (the month, its 30 days), one price field, no named paces.
        await expect(card(page).getByRole('group')).toHaveCount(1);
        const month = card(page).getByRole('group', { name: t.days });
        await expect(month).toBeVisible();
        await expect(month.locator('[data-lend-day]')).toHaveCount(30);
        await expect(card(page).getByRole('radio')).toHaveCount(0);
        await expect(card(page).getByRole('textbox')).toHaveCount(1);
        // No sideways scroll at this width.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        // Tap: Saturday 13 → 5 days, €150 a month, €1,800 a year.
        await tap(page, 13);
        const amount = (n: string) => (locale === 'en' ? `€${n}` : `${n.replace(',', ' ')} €`);
        expect(plain(await figure(page).textContent())).toBe(amount('150'));
        expect(plain(await yearLine(page).textContent())).toContain(amount('1,800'));
        await expect(count(page)).toHaveText(
          { en: '5 days a month', lv: '5 dienas mēnesī', ru: '5 дней в месяц' }[locale],
        );
        // Keyboard: from 13 a day on (14) and Space → 6 days, €180; the name says it is chosen.
        await day(page, 13).focus();
        await page.keyboard.press('ArrowRight');
        await expect(day(page, 14)).toBeFocused();
        await page.keyboard.press('Space');
        await expect(day(page, 14)).toHaveAttribute('aria-pressed', 'true');
        await expect(day(page, 14)).toHaveAccessibleName(
          { en: 'Sunday 14, chosen', lv: 'Svētdiena, 14., izvēlēta', ru: 'Воскресенье, 14, выбран' }[locale],
        );
        expect(plain(await figure(page).textContent())).toBe(amount('180'));
        await expect(page.locator('[data-lend-weeks]')).toHaveCount(0);
        // The removed things, as they were named in each language, are nowhere on the home.
        for (const word of [
          'Camera',
          'Projector',
          'Drill',
          'Fotokamera',
          'Urbjmašīna',
          'Фотокамера',
          'Дрель',
        ])
          await expect(page.getByRole('main').getByText(word, { exact: true })).toHaveCount(0);
      });

  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [1440, 900],
  ] as const)
    test(`at ${width}px the price field ${width < 640 ? 'keeps 20px at both sides of the month, which runs to the screen’s edges' : 'is exactly as wide as the month: same left and right edges'}, − and + round at its ends`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await open(page, '');
      const field = (await page.locator('[data-stepper]').boundingBox())!;
      const grid = (await page.locator('[data-lend-month-grid]').boundingBox())!;
      // On a phone only the month needs the whole screen (44px days); the pill does not touch its sides.
      const inset = width < 640 ? 20 : 0;
      expect(Math.abs(field.x - inset - grid.x), 'left edges').toBeLessThanOrEqual(0.5);
      expect(
        Math.abs(field.x + field.width + inset - (grid.x + grid.width)),
        'right edges',
      ).toBeLessThanOrEqual(0.5);
      const t = en.market.lend;
      const less = (await page.getByRole('button', { name: t.less }).boundingBox())!;
      const more = (await page.getByRole('button', { name: t.more }).boundingBox())!;
      for (const b of [less, more]) {
        expect(b.width).toBeCloseTo(44, 0);
        expect(b.height).toBeCloseTo(44, 0);
      }
      // Round: a radius of at least half the side (rounded-full).
      for (const name of [t.less, t.more])
        expect(
          await page
            .getByRole('button', { name })
            .evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius)),
        ).toBeGreaterThanOrEqual(22);
      // − at the left end, + at the right end (inside the 4px padding and the 1px border), the price centred.
      expect(less.x - field.x).toBeLessThanOrEqual(6);
      expect(field.x + field.width - (more.x + more.width)).toBeLessThanOrEqual(6);
      const input = (await page.getByRole('textbox', { name: t.price }).boundingBox())!;
      // The price (sign and number together) sits in the middle of the field.
      const price = await page.locator('[data-stepper] > span').evaluate((el) => {
        const boxes = [...el.children].map((c) => c.getBoundingClientRect());
        return { left: Math.min(...boxes.map((b) => b.left)), right: Math.max(...boxes.map((b) => b.right)) };
      });
      const middle = field.x + field.width / 2;
      expect(Math.abs((price.left + price.right) / 2 - middle)).toBeLessThanOrEqual(8);
      expect(input.x).toBeGreaterThan(less.x + less.width);
      expect(input.x + input.width).toBeLessThan(more.x);
    });

  for (const [width, height] of [
    [320, 640],
    [1440, 900],
  ] as const)
    test(`at ${width}px no cell of the month is empty: the last week runs on with the next month’s 1–5, which are never chosen`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await open(page, '');
      const grid = page.locator('[data-lend-month-grid]');
      const cells = await grid.evaluate((root) =>
        [...root.children].map((el) => ({
          text: el.textContent?.trim() ?? '',
          spill: el.hasAttribute('data-lend-spill'),
          tag: el.tagName,
          hidden: el.getAttribute('aria-hidden'),
          tab: (el as HTMLElement).tabIndex,
          color: getComputedStyle(el).color,
          background: getComputedStyle(el).backgroundColor,
          top: el.getBoundingClientRect().top,
        })),
      );
      expect(cells).toHaveLength(35);
      expect(cells.filter((c) => c.text === '')).toEqual([]);
      const spill = cells.filter((c) => c.spill);
      expect(spill.map((c) => c.text)).toEqual(['1', '2', '3', '4', '5']);
      // All in the last row, beside 29 and 30.
      expect(new Set(cells.slice(28).map((c) => Math.round(c.top))).size).toBe(1);
      for (const c of spill) {
        expect(c.tag).toBe('SPAN');
        expect(c.hidden).toBe('true');
        expect(c.tab).toBe(-1);
        expect(c.background).toBe('rgba(0, 0, 0, 0)');
        // Quieter than the month's own days.
        expect(c.color).not.toBe(cells[0]!.color);
      }
      // Not reachable as a control: the month still has 30 days for a screen reader.
      await expect(
        page.getByRole('group', { name: en.market.lend.days }).getByRole('button', { name: /day \d/ }),
      ).toHaveCount(30);
      // A click on a spill-over day changes nothing.
      for (const n of [1, 5]) await grid.locator(`[data-lend-spill="${n}"]`).click();
      expect(await chosen(page)).toEqual([6, 7, 20, 21]);
      await expect(count(page)).toHaveText('4 days a month');
      await expect(figure(page)).toHaveText('€120');
      // A drag from 29 over 30 into the spill-over days paints 29 and 30 only.
      const centre = async (loc: ReturnType<Page['locator']>) => {
        const b = (await loc.boundingBox())!;
        return [b.x + b.width / 2, b.y + b.height / 2] as const;
      };
      await page.mouse.move(...(await centre(day(page, 29))));
      await page.mouse.down();
      await page.mouse.move(...(await centre(day(page, 30))), { steps: 3 });
      await page.mouse.move(...(await centre(grid.locator('[data-lend-spill="3"]'))), { steps: 3 });
      await page.mouse.move(...(await centre(grid.locator('[data-lend-spill="5"]'))), { steps: 3 });
      await page.mouse.up();
      expect(await chosen(page)).toEqual([6, 7, 20, 21, 29, 30]);
      await expect(count(page)).toHaveText('6 days a month');
      // The keyboard stops at 30.
      await day(page, 30).focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('End');
      await expect(day(page, 30)).toBeFocused();
    });

  test('the page has two ways to lend in its main part (the hero, the calculator; no closing call since T-119), and no Rent / Lend doors', async ({
    page,
  }) => {
    await open(page, '');
    // The hero's outlined button and the calculator's filled one, nothing else.
    await expect(page.getByRole('main').locator('a[href="/listings/new"]')).toHaveCount(2);
    await expect(page.locator('[data-home-slide="hero"] a[href="/listings/new"]')).toHaveCount(1);
    await expect(block(page).locator('a[href="/listings/new"]')).toHaveCount(1);
    await expect(page.locator('[data-home-slide="closing"]')).toHaveCount(0);
    await expect(page.locator('[data-home-slide="start"]')).toHaveCount(0);
  });
});

/** Every figure the page draws, frame by frame, for `ms` after the next change. */
async function framesAfter(page: Page, change: () => Promise<void>, ms = 700): Promise<string[]> {
  await page.evaluate((ms) => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    const el = document.querySelector('[data-lend-month]')!;
    const start = performance.now();
    const tick = () => {
      const text = el.textContent ?? '';
      if (seen.at(-1) !== text) seen.push(text);
      if (performance.now() - start < ms) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, ms);
  await change();
  await page.waitForTimeout(ms + 100);
  return page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

test.describe('the lend calculator for a screen reader and in motion', () => {
  test('one polite status says the result once per change; the running figure is hidden from screen readers', async ({
    page,
  }) => {
    const t = en.market.lend;
    await open(page, '');
    // The hero's search has its own status for its suggestions; the calculator has one.
    await expect(block(page).getByRole('status')).toHaveCount(1);
    const status = card(page).getByRole('status');
    await expect(status).toHaveText('€120 in a month, €1,440 in a year at this pace.');
    expect(await figure(page).evaluate((el) => el.closest('[aria-hidden="true"]') !== null)).toBe(true);
    // Count what the status holds while the visitor changes three things in a row.
    await status.evaluate((el) => {
      const said: string[] = [];
      (window as unknown as { said: string[] }).said = said;
      new MutationObserver(() => said.push(el.textContent ?? '')).observe(el, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });
    await tap(page, 13);
    await page.getByRole('button', { name: t.more }).click();
    await page.getByRole('button', { name: t.more }).click();
    await expect(figure(page)).toHaveText('€160');
    await expect(status).toHaveText('€160 in a month, €1,920 in a year at this pace.');
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([
      '€160 in a month, €1,920 in a year at this pace.',
    ]);
  });

  test('the figure runs to its new value, and changes at once with reduced motion', async ({ page }) => {
    await open(page, '');
    // Ten days at once by Clear and back is not a person's way; a drag over a week is: 1–5 → 9 days, €270.
    const running = await framesAfter(page, async () => {
      const [a, b] = [(await day(page, 1).boundingBox())!, (await day(page, 5).boundingBox())!];
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
      await page.mouse.up();
    });
    expect(running[0]).toBe('€120');
    expect(running.at(-1)).toBe('€270');
    expect(running.length).toBeGreaterThan(3);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const still = await framesAfter(page, () =>
      page.getByRole('button', { name: en.market.lend.clear }).click(),
    );
    expect(still).toEqual(['€270', '€0']);
  });
});

test.describe('the lend calculator for axe', () => {
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`in the ${scheme} theme`, () => {
      test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
      for (const { locale, prefix } of LANGUAGES)
        for (const [width, height] of [
          [320, 640],
          [390, 844],
          [1440, 900],
        ] as const)
          test(`in ${locale} at ${width}px the calculator has no axe violations, with days chosen and not`, async ({
            page,
            context,
          }) => {
            await context.addCookies([{ name: 'yoyo-theme', value: scheme, domain: 'localhost', path: '/' }]);
            await page.setViewportSize({ width, height });
            await open(page, prefix);
            await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
            await tap(page, 13);
            await day(page, 13).focus();
            await animationsDone(page);
            const { violations } = await new AxeBuilder({ page })
              .include('[data-home-slide="earn"]')
              .analyze();
            expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
          });
    });
});
