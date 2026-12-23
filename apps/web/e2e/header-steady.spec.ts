import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { fontsReady } from './support/layout';

/**
 * The computer header holds still from its first paint: the search field and the group on its right
 * keep their place when the session arrives, for a visitor (Sign in / Sign up) and for a signed-in person
 * (messages, notifications, the account). Before, the bar painted a 40px placeholder and the field shrank by
 * about 145px at 1440 when the visitor buttons came in.
 *
 * "First paint" is the server's page as the browser lays it out before any script runs (a context without
 * JavaScript, the same cookies); "settled" is the live page once the session is known and the network is quiet.
 */
const LANGUAGES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;
const WIDTHS = [1024, 1280, 1440] as const;

type Bar = { field: number; fieldX: number; endX: number; endWidth: number };

/** The field's width and place, and the right group's place and width, in whole pixels. */
async function bar(page: Page): Promise<Bar> {
  await fontsReady(page);
  return page.evaluate(() => {
    const box = (selector: string) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`missing ${selector}`);
      return el.getBoundingClientRect();
    };
    const field = box('[data-header-search]');
    const end = box('[data-header-capsule] > :last-child');
    return {
      field: Math.round(field.width),
      fieldX: Math.round(field.left),
      endX: Math.round(end.left),
      endWidth: Math.round(end.width),
    };
  });
}

async function firstPaint(browser: Browser, from: BrowserContext, url: string, width: number) {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    storageState: await from.storageState(),
    viewport: { width, height: 900 },
  });
  try {
    const page = await context.newPage();
    await page.goto(url);
    return await bar(page);
  } finally {
    await context.close();
  }
}

/** Equal within a pixel (rounding of fractional layouts). */
function expectSame(first: Bar, settled: Bar, what: string) {
  for (const key of Object.keys(first) as (keyof Bar)[]) {
    expect(
      Math.abs(first[key] - settled[key]),
      `${what}: ${key} first ${first[key]} → settled ${settled[key]}`,
    ).toBeLessThanOrEqual(1);
  }
}

for (const { locale, prefix, m } of LANGUAGES) {
  test(`a visitor's header in ${locale} holds still from the first paint at 1024/1280/1440`, async ({
    page,
    context,
    browser,
  }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const first = await firstPaint(browser, context, `${prefix}/`, width);
      await page.goto(`${prefix}/`);
      await expect(
        page.getByRole('banner').getByRole('link', { name: m.header.signIn, exact: true }),
      ).toBeVisible();
      await page.waitForLoadState('networkidle');
      expectSame(first, await bar(page), `visitor ${locale} ${width}`);
    }
  });

  test(`a signed-in header in ${locale} holds still from the first paint at 1024/1280/1440`, async ({
    page,
    context,
    browser,
  }) => {
    await asOwnVisitor(context);
    await registerByApi(context.request, { locale });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const first = await firstPaint(browser, context, `${prefix}/`, width);
      await page.goto(`${prefix}/`);
      await expect(
        page.getByRole('banner').getByRole('button', { name: new RegExp(`^${m.header.account}`) }),
      ).toBeVisible();
      await page.waitForLoadState('networkidle');
      expectSame(first, await bar(page), `signed in ${locale} ${width}`);
    }
  });
}

/**
 * The words in the header field follow the address: read after the client has moved to the
 * results page, not while it is still on its way there, and gone again on a page without a search.
 */
test('the header field shows what was searched on /search and is empty again back on /c', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const field = page.getByRole('banner').getByRole('combobox', { name: en.nav.search });
  await page.goto('/c');
  await expect(field).toHaveValue('');
  await field.fill('tent');
  await field.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=tent$/);
  await expect(field).toHaveValue('tent');
  await page.goBack();
  await expect(page).toHaveURL(/\/c$/);
  await expect(field).toHaveValue('');
  await page.goto('/search?q=a');
  await expect(field).toHaveValue('a');
  await field.fill('b');
  await field.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=b$/);
  await expect(field).toHaveValue('b');
  await page.goto('/c');
  await expect(field).toHaveValue('');
});
