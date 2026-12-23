import { expect, test } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor } from './support/accounts';

/**
 * One way in: the header offers a visitor ONE "Sign in"; /register is the same flow, so it moves to
 * /login for good with its query; the password sign-in is a sub-step of the same frame, there and back. And the
 * header's "+ Lend an item" is back as a filled pill that fits the bar at 1024/1280/1440 in every language.
 */
const LANGUAGES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

for (const { locale, prefix, m } of LANGUAGES) {
  test(`${locale}: a visitor's header has one sign-in entry and a filled "+ Lend an item" that fits at 1024/1280/1440`, async ({
    page,
  }) => {
    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${prefix}/c`);
      const header = page.getByRole('banner');
      const signIn = header.getByRole('link', { name: m.header.signIn, exact: true });
      await expect(signIn).toBeVisible();
      await expect(signIn).toHaveAttribute('href', `${prefix}/login`);
      await expect(header.getByRole('link', { name: m.header.signUp, exact: true })).toHaveCount(0);
      await expect(header.locator('a[href*="/register"]')).toHaveCount(0);

      const lend = header.locator('[data-header-lend]');
      await expect(lend).toBeVisible();
      await expect(lend).toHaveText(m.header.lendItem);
      await expect(lend.locator('svg')).toBeVisible();
      // Filled with the accent, flat.
      const look = await lend.evaluate((el) => {
        const s = getComputedStyle(el);
        return { bg: s.backgroundColor, shadow: s.boxShadow };
      });
      expect(look.bg).not.toBe('rgba(0, 0, 0, 0)');
      expect(look.shadow).toBe('none');

      // Everything in the capsule fits: no child spills over its right edge, nothing is cut.
      const spill = await page.evaluate(() => {
        const capsule = document.querySelector('[data-header-capsule]')!;
        const edge = capsule.getBoundingClientRect().right;
        const cut = [...capsule.querySelectorAll('a, button')].filter(
          (el) => el.checkVisibility() && el.scrollWidth > el.clientWidth + 1,
        ).length;
        const over = Math.max(
          ...[...capsule.children].map((el) => Math.round(el.getBoundingClientRect().right - edge)),
        );
        return { over, cut };
      });
      expect(spill, `${locale} ${width}`).toEqual({ over: expect.any(Number), cut: 0 });
      expect(spill.over, `${locale} ${width}`).toBeLessThanOrEqual(0);
    }
  });

  test(`${locale}: /register moves to /login for good, keeping next, and shows the same flow`, async ({
    page,
  }) => {
    const response = await page.request.get(`${prefix}/register?next=%2Fsettings`, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers()['location']).toBe(`${prefix}/login?next=%2Fsettings`);

    await page.goto(`${prefix}/register?next=%2Fsettings`);
    await expect(page).toHaveURL(new RegExp(`${prefix}/login\\?next=%2Fsettings$`));
    const title = page.getByRole('heading', { level: 1, name: m.auth.flow.email.title });
    await expect(title).toBeVisible();
    await page.goto(`${prefix}/login?next=%2Fsettings`);
    await expect(title).toBeVisible();
    await expect(page).toHaveTitle(`${m.auth.flow.email.title} · Yoyo`);
  });
}

test('the password sign-in is reachable from step 1 and leads back, keeping next', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login?next=%2Fsettings');
  await page.getByRole('link', { name: en.auth.flow.email.password }).click();
  await expect(page).toHaveURL(/\/login\/password\?next=%2Fsettings$/);
  await expect(page.getByRole('heading', { level: 1, name: en.auth.login.title })).toBeVisible();
  // The same frame: the wordmark bar with ✕ to next.
  await expect(page.getByRole('link', { name: en.auth.flow.close })).toHaveAttribute('href', '/settings');

  await page.getByRole('link', { name: en.auth.flow.backToCode }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
  await expect(page.getByRole('heading', { level: 1, name: en.auth.flow.email.title })).toBeVisible();
});
