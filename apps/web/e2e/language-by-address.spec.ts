import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };

/**
 * Every URL serves its own language (SEO rule, 2026-11-06): no redirect from Accept-Language or a
 * cookie, and no window that offers another language either (owner, 2026-12-23). The language is
 * changed in the language menu alone, which remembers it in NEXT_LOCALE. Runs in Chromium and on an
 * iPhone (WebKit project in playwright.config.ts).
 */

const choice = async (context: BrowserContext) =>
  (await context.cookies()).find((cookie) => cookie.name === 'NEXT_LOCALE')?.value;

/** Nothing on the page offers it in another language, in any of the three. */
async function expectNoLanguageWindow(page: Page) {
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(
    page.getByText(/also available in English|pieejama arī latviešu|есть и на русском языке/),
  ).toHaveCount(0);
  await expect(page.locator('[data-language-suggestion]')).toHaveCount(0);
}

test.describe('no forced redirect', () => {
  test('/ answers in English even for a Latvian browser or a Russian cookie', async ({ request }) => {
    const latvian = await request.get('/', {
      headers: { 'Accept-Language': 'lv-LV,lv;q=0.9' },
      maxRedirects: 0,
    });
    expect(latvian.status()).toBe(200);
    expect(await latvian.text()).toContain('<html lang="en"');
    expect(latvian.headers()['set-cookie'] ?? '').not.toContain('NEXT_LOCALE');

    const cookie = await request.get('/faq', { headers: { Cookie: 'NEXT_LOCALE=ru' }, maxRedirects: 0 });
    expect(cookie.status()).toBe(200);
    expect(await cookie.text()).toContain('<html lang="en"');
  });

  test('/lv answers in Latvian for an English browser', async ({ request }) => {
    const response = await request.get('/lv', {
      headers: { 'Accept-Language': 'en-US,en;q=0.9' },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('<html lang="lv"');
  });
});

for (const [browserLanguage, path, pageLanguage] of [
  ['lv-LV', '/', 'en'],
  ['ru-RU', '/faq', 'en'],
  ['en-US', '/lv/faq', 'lv'],
] as const) {
  test.describe(`a first visit to ${path} with a ${browserLanguage} browser`, () => {
    test.use({ locale: browserLanguage });

    test('shows the page in its own language, offers no other and remembers nothing', async ({
      page,
      context,
    }) => {
      await page.goto(path);
      await expectNoLanguageWindow(page);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page.locator('html')).toHaveAttribute('lang', pageLanguage);
      expect(await choice(context)).toBeUndefined();
    });
  });
}

test.describe('the language menu', () => {
  test.use({ locale: 'lv-LV' });

  test('still changes the language and remembers it', async ({ page, context }) => {
    await page.goto('/forgot-password');
    if (page.viewportSize()!.width < 1024) {
      // On a phone (the iPhone project) the languages are links in the phone menu (owner).
      await page
        .locator('[data-site-header]')
        .getByRole('button', { name: en.header.openMenu, exact: true })
        .click();
      await page
        .locator('[data-phone-menu]')
        .getByRole('navigation', { name: en.language.label })
        .getByRole('link', { name: 'Русский, ru' })
        .click();
    } else {
      await page
        .locator('[data-site-header]')
        .getByRole('button', { name: new RegExp(`^${en.language.label}: `) })
        .click();
      await page.locator('[data-site-header]').getByRole('menuitemradio', { name: 'Русский' }).click();
    }
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    expect(await choice(context)).toBe('ru');
    await expectNoLanguageWindow(page);
  });
});
