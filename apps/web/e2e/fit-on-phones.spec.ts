import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, PASSWORD, registerByApi, uniqueEmail } from './support/accounts';
import { readyListingByApi, serveBlankMapTiles, signInAsAdmin } from './support/listings';
import { overflows } from './support/layout';
import { latestTo, linkFrom } from './support/mailpit';

/**
 * Long words in the big display titles must fit narrow phones in every language: the page never
 * scrolls sideways and no title is wider than its own box. Found on a real iPhone, where the Russian
 * "ПОЧТА ПОДТВЕРЖДЕНА" ran past the card and made the whole page wider than the screen.
 */
const LOCALES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;

/** The smallest phones still around (iPhone SE 1st gen) and a current iPhone. */
const WIDTHS = [320, 390];

for (const { locale, prefix, m } of LOCALES) {
  for (const width of WIDTHS) {
    test.describe(`${locale} at ${width}px`, () => {
      test.use({ viewport: { width, height: 800 } });

      test.beforeEach(async ({ context }) => {
        await asOwnVisitor(context);
      });

      /** Waits for the screen (its h1, when given), then checks it fits; failures are collected. */
      async function fits(page: Page, screen: string, title?: string) {
        await test.step(screen, async () => {
          if (title) await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
          expect.soft(await overflows(page), `${screen} overflows at ${width}px (${locale})`).toEqual([]);
        });
      }

      test('public pages and signed-out auth screens fit', async ({ page }) => {
        await page.goto(`${prefix}/`);
        await fits(page, 'home', m.market.hero.title);

        await page.goto(`${prefix}/no-such-page`);
        await fits(page, 'not found', m.notFound.title);

        await page.goto('/no-such-file.txt');
        await fits(page, 'global not found', en.notFound.title);

        if ((await page.goto(`${prefix}/styleguide`))?.status() === 200) {
          await fits(page, 'styleguide', m.styleguide.title);
        }

        await page.goto(`${prefix}/login`);
        await fits(page, 'sign in with a code', m.auth.flow.email.title);

        await page.goto(`${prefix}/login/password`);
        await fits(page, 'login', m.auth.login.title);

        await page.goto(`${prefix}/register/password`);
        await fits(page, 'register', m.auth.register.title);

        await page.goto(`${prefix}/forgot-password`);
        await fits(page, 'forgot password', m.auth.forgot.title);
        await page.getByLabel(m.auth.fields.email).fill(uniqueEmail('nobody'));
        await page.getByRole('button', { name: m.auth.forgot.submit }).click();
        await fits(page, 'forgot password: check your email', m.auth.forgot.sent.title);

        await page.goto(`${prefix}/reset-password`);
        await fits(page, 'reset password without a token', m.auth.reset.invalid.title);

        await page.goto(`${prefix}/reset-password?token=not-a-real-token`);
        await fits(page, 'reset password form', m.auth.reset.title);
        await page.getByLabel(m.auth.fields.newPassword, { exact: true }).fill(PASSWORD);
        await page.getByLabel(m.auth.fields.repeatPassword).fill(PASSWORD);
        await page.getByRole('button', { name: m.auth.reset.submit }).click();
        await fits(page, 'reset password with a bad token', m.auth.reset.invalid.title);

        await page.goto(`${prefix}/verify-email`);
        await fits(page, 'verify email without a token', m.auth.verify.invalid.title);

        await page.goto(`${prefix}/verify-email?token=not-a-real-token`);
        await fits(page, 'verify email with a bad token', m.auth.verify.invalid.title);
      });

      test('listing screens fit: every builder step, my items, moderation', async ({
        page,
        browser,
        baseURL,
      }) => {
        await serveBlankMapTiles(page);
        await registerByApi(page.request, { locale });
        await page.goto(`${prefix}/listings/new`);
        await fits(page, 'new listing', m.builder.titleNew);

        const listing = await readyListingByApi(page.request);
        for (const step of ['photos', 'basics', 'attributes', 'price', 'place', 'rules'] as const) {
          await page.goto(`${prefix}/listings/${listing.id}/edit?step=${step}`);
          await expect(page.getByRole('heading', { level: 2, name: m.builder.steps[step] })).toBeVisible();
          // A draft keeps the new listing's title ("Lend an item") until it is published.
          await fits(page, `builder: ${step}`, m.builder.titleNew);
        }
        await page.goto(`${prefix}/dashboard/lending`);
        await expect(page.getByRole('tab', { name: m.profile.myItems, selected: true })).toBeVisible();
        await fits(page, 'my items (own profile)');
        await page.goto(`${prefix}/admin/listings`);
        await fits(page, 'moderation: no access', m.noAccess.title);

        const admin = await browser.newContext({ baseURL, viewport: { width, height: 800 } });
        await asOwnVisitor(admin);
        const adminPage = await admin.newPage();
        await signInAsAdmin(adminPage);
        await adminPage.goto(`${prefix}/admin/listings`);
        await expect(adminPage.getByRole('heading', { level: 1, name: m.moderation.title })).toBeVisible();
        expect.soft(await overflows(adminPage), `moderation overflows at ${width}px (${locale})`).toEqual([]);
        await admin.close();
      });

      test('the phone menu of a signed-in person fits: the public name, no tile alone on a row, Saved and Settings', async ({
        page,
      }) => {
        const { username } = await registerByApi(page.request, { locale });
        await page.goto(`${prefix}/`);
        // "Open the menu", or "Open the menu, 1 new" once the welcome notification has come.
        await page.getByRole('button', { name: new RegExp(`^${m.header.openMenu}`) }).click();
        const menu = page.getByRole('dialog', { name: m.header.menu });
        await expect(menu).toBeVisible();
        // The same name the profile shows, not the full name.
        await expect(menu.getByRole('link', { name: new RegExp(m.mySpace.menu) })).toContainText(
          `@${username}`,
        );
        await expect(menu.getByRole('link', { name: m.saved.title })).toHaveAttribute(
          'href',
          `${prefix}/saved`,
        );
        await expect(menu.getByRole('link', { name: m.header.settings })).toHaveAttribute(
          'href',
          `${prefix}/settings`,
        );

        const tiles = await menu.locator('ul.grid > li').evaluateAll((items) =>
          items.map((li) => {
            const r = li.getBoundingClientRect();
            const label = li.querySelector('a > span:last-child') as HTMLElement;
            return {
              top: Math.round(r.top),
              left: Math.round(r.left),
              width: Math.round(r.width),
              labelFits: label.scrollWidth <= label.clientWidth + 0.5,
            };
          }),
        );
        expect(tiles).toHaveLength(6);
        // Rows of two equal tiles: every row full, none alone.
        const rows = new Map<number, number>();
        for (const t of tiles) rows.set(t.top, (rows.get(t.top) ?? 0) + 1);
        expect([...rows.values()]).toEqual([2, 2, 2]);
        expect(new Set(tiles.map((t) => t.width)).size).toBe(1);
        expect(
          tiles.every((t) => t.labelFits),
          'every tile label fits its tile',
        ).toBe(true);
        expect.soft(await overflows(page), `phone menu overflows at ${width}px (${locale})`).toEqual([]);

        await menu.getByRole('link', { name: m.saved.title }).click();
        await expect(page).toHaveURL(new RegExp(`${prefix}/saved$`));
        await fits(page, 'saved', m.saved.title);
      });

      test('screens reached from real emails, and the settings, fit', async ({ page, context }) => {
        const { email } = await registerByApi(page.request, { locale });
        const verifyLink = linkFrom(await latestTo(email), '/verify-email');
        expect(verifyLink).toMatch(new RegExp(`^${prefix}/verify-email\\?token=`));

        await page.goto(verifyLink);
        await fits(page, 'verify email: confirmed', m.auth.verify.done.title);
        await page.goto(verifyLink);
        await fits(page, 'verify email: link used', m.auth.verify.used.title);

        await page.goto(`${prefix}/settings`);
        await fits(page, 'settings: the list of sections', m.settings.title);
        for (const key of ['profile', 'account', 'security', 'notifications'] as const) {
          await page.goto(`${prefix}/settings/${key}`);
          await fits(page, `settings: ${key}`, m.settings.nav[key].label);
        }

        await context.clearCookies();
        await page.goto(`${prefix}/forgot-password`);
        await page.getByLabel(m.auth.fields.email).fill(email);
        await page.getByRole('button', { name: m.auth.forgot.submit }).click();
        await expect(page.getByRole('heading', { level: 1, name: m.auth.forgot.sent.title })).toBeVisible();
        const resetLink = linkFrom(
          await latestTo(email, (mail) => mail.text.includes('/reset-password')),
          '/reset-password',
        );

        await page.goto(resetLink);
        await fits(page, 'reset password: valid link', m.auth.reset.title);
        await page.getByLabel(m.auth.fields.newPassword, { exact: true }).fill('a brand new passphrase');
        await page.getByLabel(m.auth.fields.repeatPassword).fill('a brand new passphrase');
        await page.getByRole('button', { name: m.auth.reset.submit }).click();
        await fits(page, 'home after the reset', m.market.hero.title);

        await page.goto(resetLink);
        await page.getByLabel(m.auth.fields.newPassword, { exact: true }).fill('yet another passphrase');
        await page.getByLabel(m.auth.fields.repeatPassword).fill('yet another passphrase');
        await page.getByRole('button', { name: m.auth.reset.submit }).click();
        await fits(page, 'reset password: link used', m.auth.reset.used.title);
      });
    });
  }
}

test('a table of a legal page is read on a phone without moving it sideways', async ({ page, context }) => {
  await asOwnVisitor(context);
  const cut: string[] = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const { prefix } of LOCALES)
      for (const path of ['/privacy', '/cookies']) {
        await page.goto(`${prefix}${path}`);
        const tables = page.getByRole('region').filter({ has: page.getByRole('table') });
        await expect(tables.first()).toBeVisible();
        for (const [at, hidden] of (
          await tables.evaluateAll((all) => all.map((el) => el.scrollWidth - el.clientWidth))
        ).entries())
          if (hidden > 0) cut.push(`${prefix}${path} at ${width}, table ${at + 1}: ${hidden}px out of sight`);
      }
  }
  expect(cut).toEqual([]);
});
