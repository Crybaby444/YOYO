import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import deals from '../messages/deals/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, formError, registerByApi, signInWithForm } from './support/accounts';
import { animationsDone, overflows } from './support/layout';

const s = en.settings.security;

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

test('a visitor is sent to sign in first and comes back to the settings', async ({ page }) => {
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
});

test.describe('the four sections', () => {
  const nav = en.settings.nav;
  const rail = (page: Page) => page.getByRole('navigation', { name: en.settings.title });

  test('on a laptop /settings opens Profile beside the rail, which marks where you are', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const { username } = await registerByApi(page.request);
    await page.goto('/settings');

    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nav.profile.label);
    await expect(page.getByTestId('settings-summary').filter({ visible: true })).toContainText(
      `@${username}`,
    );
    await expect(rail(page).getByRole('link')).toHaveText([
      nav.profile.label,
      nav.account.label,
      nav.security.label,
      nav.notifications.label,
    ]);
    await expect(rail(page).getByRole('link', { name: nav.profile.label })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // No "SETTINGS" title over a "PROFILE" title: one heading, the section's.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: en.settings.title })).toHaveCount(0);

    await rail(page).getByRole('link', { name: nav.security.label }).click();
    await expect(page).toHaveURL(/\/settings\/security$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nav.security.label);
    await expect(rail(page).getByRole('link', { name: nav.security.label })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(rail(page).getByRole('link', { name: nav.profile.label })).not.toHaveAttribute(
      'aria-current',
    );
  });

  test('on a phone /settings is the list of sections; each opens its page with a way back', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await registerByApi(page.request);
    await page.goto('/settings');

    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(en.settings.title);
    await expect(page.getByTestId('settings-summary').filter({ visible: true })).toBeVisible();
    const list = page.getByRole('navigation', { name: en.settings.title });
    await expect(list.getByRole('link')).toHaveCount(4);
    await expect(list.getByRole('link', { name: new RegExp(nav.account.label) })).toContainText(
      nav.account.description,
    );

    await list.getByRole('link', { name: new RegExp(nav.account.label) }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nav.account.label);
    await page.getByRole('main').getByRole('link', { name: en.settings.title }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(en.settings.title);
  });

  test('the old deep link /settings#identity lands on Account, at the identity check', async ({ page }) => {
    await registerByApi(page.request);
    await page.goto('/settings#identity');

    await expect(page).toHaveURL(/\/settings\/account#identity$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nav.account.label);
    await expect(page.locator('#identity')).toBeInViewport();
  });
});

test.describe('profile', () => {
  test('a new name shows in the user menu: new initials, the public name stays the handle', async ({
    page,
  }) => {
    const { username } = await registerByApi(page.request, { name: 'Anna' });
    await page.goto('/settings/profile');

    await page.getByLabel(en.auth.fields.fullName, { exact: true }).fill('Jānis Ozols');
    await page.getByRole('button', { name: en.settings.saveBar.save }).click();
    // By the bar's state, not its words: "Unsaved changes" holds "saved" too.
    await expect(page.locator('[data-save-bar="saved"]')).toContainText(en.settings.saveBar.saved);

    // The bar steps away while scrolling down and comes back on the way up (like a yo-yo).
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.getByRole('button', { name: new RegExp(`^${en.header.account}`) })).toHaveText(/, JO$/);
    await page.getByRole('button', { name: new RegExp(`^${en.header.account}`) }).click();
    // The menu names the person as the profile does: the @username, never the full name.
    const menuCard = page.getByRole('menu').locator('..');
    await expect(menuCard.getByText(`@${username}`)).toBeVisible();
    await expect(menuCard.getByText('JO', { exact: true })).toBeVisible();
    await expect(menuCard.getByText('Jānis Ozols')).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel(en.auth.fields.fullName, { exact: true })).toHaveValue('Jānis Ozols');
  });

  test('the preview follows the typing; the save bar shows only with changes; Discard puts them back', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { username } = await registerByApi(page.request, { name: 'Anna Bērziņa' });
    await page.goto('/settings/profile');

    const preview = page.locator('[data-profile-preview]');
    await expect(preview.getByText('Anna', { exact: true })).toBeVisible();
    await expect(preview.getByText(`@${username}`)).toBeVisible();
    await expect(preview).not.toContainText('Bērziņa');
    // The numbers arrive from the public profile: a new account has zeros.
    await expect(preview.locator('[data-profile-stats] li')).toHaveText([/^0\s/, /^0\s/, /^0\s/]);
    await expect(page.locator('[data-save-bar]')).toBeHidden();

    await page.getByLabel(en.auth.fields.fullName, { exact: true }).fill('Jānis Ozols');
    await page.getByLabel(en.settings.profile.city).fill('Jelgava');
    await expect(preview.getByText('Jānis', { exact: true })).toBeVisible();
    await expect(preview).toContainText('Jelgava · ');
    await expect(preview).not.toContainText('Ozols');

    const bar = page.locator('[data-save-bar]');
    await expect(bar).toBeVisible();
    await expect(bar.getByRole('status')).toHaveText(en.settings.saveBar.unsaved);
    // The bar floats inside the screen, wholly, while the form is longer than it.
    const box = (await bar.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);

    await bar.getByRole('button', { name: en.settings.saveBar.discard }).click();
    await expect(bar).toBeHidden();
    await expect(page.getByLabel(en.auth.fields.fullName, { exact: true })).toHaveValue('Anna Bērziņa');
    await expect(preview.getByText('Anna', { exact: true })).toBeVisible();
  });

  for (const [locale, m] of Object.entries({ en, lv, ru })) {
    test(`the save bar and the leave dialog fit a 320px phone and pass axe (${locale})`, async ({ page }) => {
      const prefix = locale === 'en' ? '' : `/${locale}`;
      const serious = async () => {
        await animationsDone(page);
        const { violations } = await new AxeBuilder({ page }).analyze();
        return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);
      };
      await page.setViewportSize({ width: 320, height: 640 });
      await registerByApi(page.request, { locale });
      await page.goto(`${prefix}/settings/profile`);

      await page.getByLabel(m.settings.profile.city).fill('Daugavpils');
      const bar = page.locator('[data-save-bar="dirty"]');
      await expect(bar.getByRole('button', { name: m.settings.saveBar.save })).toBeVisible();
      await expect(bar.getByRole('button', { name: m.settings.saveBar.discard })).toBeVisible();
      expect(await overflows(page)).toEqual([]);
      expect(await serious()).toEqual([]);

      await page.getByRole('main').getByRole('link', { name: m.settings.title }).click();
      const ask = page.getByRole('dialog', { name: m.settings.saveBar.leaveTitle });
      await expect(ask).toBeVisible();
      expect(await overflows(page)).toEqual([]);
      expect(await serious()).toEqual([]);
      await ask.getByRole('button', { name: m.settings.saveBar.keepEditing }).click();

      await bar.getByRole('button', { name: m.settings.saveBar.save }).click();
      await expect(page.locator('[data-save-bar="saved"]')).toContainText(m.settings.saveBar.saved);
      expect(await overflows(page)).toEqual([]);
    });
  }

  test('leaving with unsaved changes asks first, by a link and by Back', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerByApi(page.request, { name: 'Anna' });
    await page.goto('/settings/account');
    const rail = page.getByRole('navigation', { name: en.settings.title });
    // Inside the site, so Back stays in the app (a page loaded from the address bar would unload instead).
    await rail.getByRole('link', { name: en.settings.nav.profile.label }).click();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    let nativeDialogs = 0;
    page.on('dialog', (dialog) => {
      nativeDialogs += 1;
      void dialog.dismiss();
    });

    await page.getByLabel(en.settings.profile.city).fill('Ventspils');

    // A link: our own dialog; Keep editing stays with the changes.
    await rail.getByRole('link', { name: en.settings.nav.security.label }).click();
    const ask = page.getByRole('dialog', { name: en.settings.saveBar.leaveTitle });
    await expect(ask).toBeVisible();
    await ask.getByRole('button', { name: en.settings.saveBar.keepEditing }).click();
    await expect(ask).toBeHidden();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(page.getByLabel(en.settings.profile.city)).toHaveValue('Ventspils');

    // Back: the same question, the address stays.
    await page.evaluate(() => window.history.back());
    await expect(ask).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await ask.getByRole('button', { name: en.settings.saveBar.keepEditing }).click();
    await expect(page.getByLabel(en.settings.profile.city)).toHaveValue('Ventspils');

    // Leave: goes, and nothing was saved.
    await rail.getByRole('link', { name: en.settings.nav.security.label }).click();
    await ask.getByRole('button', { name: en.settings.saveBar.leave }).click();
    await expect(page).toHaveURL(/\/settings\/security$/);
    expect((await (await page.request.get('/api/v1/me')).json()).user.city).toBeNull();

    // After saving, links go at once.
    await page.goto('/settings/profile');
    await page.getByLabel(en.settings.profile.city).fill('Ventspils');
    await page.getByRole('button', { name: en.settings.saveBar.save }).click();
    // By the bar's state, not its words: "Unsaved changes" holds "saved" too.
    await expect(page.locator('[data-save-bar="saved"]')).toContainText(en.settings.saveBar.saved);
    await rail.getByRole('link', { name: en.settings.nav.security.label }).click();
    await expect(page).toHaveURL(/\/settings\/security$/);
    expect(nativeDialogs).toBe(0);
  });
});

test.describe('account', () => {
  const a = en.settings.account;

  test('shows the sign-in email and sends the confirmation again', async ({ page }) => {
    const { email } = await registerByApi(page.request);
    await page.goto('/settings/account');

    const group = page.getByRole('region', { name: a.basics });
    await expect(group.getByText(email)).toBeVisible();
    await expect(group.getByText(a.email.notConfirmed)).toBeVisible();
    await expect(group.getByRole('textbox')).toHaveCount(0);
    await group.getByRole('button', { name: en.banner.verifyEmail.resend }).click();
    await expect(group.getByText(en.banner.verifyEmail.sent)).toBeVisible();
  });

  test('choosing Latvian saves it and moves the page to /lv/settings/account, in Latvian', async ({
    page,
  }) => {
    await registerByApi(page.request);
    await page.goto('/settings/account');

    await page.getByRole('combobox', { name: a.language.label }).click();
    await page.getByRole('option', { name: 'Latviešu' }).click();

    await expect(page).toHaveURL(/\/lv\/settings\/account$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'lv');
    await expect(page.getByRole('heading', { level: 1, name: lv.settings.nav.account.label })).toBeVisible();
    await expect(page.getByRole('combobox', { name: lv.settings.account.language.label })).toHaveText(
      'Latviešu',
    );
    expect((await (await page.request.get('/api/v1/me')).json()).user.locale).toBe('lv');
  });

  test('Delete account is outlined in the warning colour, at rest, in the danger sheet last', async ({
    page,
  }) => {
    await registerByApi(page.request);
    await page.goto('/settings/account');
    const danger = page.getByRole('region', { name: a.danger.title });
    await expect(page.getByRole('region').last()).toHaveAccessibleName(a.danger.title);
    const button = danger.getByRole('button', { name: s.delete.open });
    await page.mouse.move(0, 0);
    const [edge, warning] = await button.evaluate((el) => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--danger)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return [getComputedStyle(el).borderTopColor, colour];
    });
    expect(edge).toBe(warning);
    expect(edge).not.toBe(await page.evaluate(() => getComputedStyle(document.body).color)); // not the ink
  });

  test('on a phone the row controls line up on one left edge', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await registerByApi(page.request);
    await page.goto('/settings/account');
    await expect(page.getByRole('main').getByRole('button', { name: s.delete.open })).toBeVisible();
    await animationsDone(page);
    const left = async (name: RegExp | string, role: 'button' | 'combobox' | 'link') =>
      Math.round((await page.getByRole('main').getByRole(role, { name }).boundingBox())!.x);
    const resend = await left(en.banner.verifyEmail.resend, 'button');
    expect(await left(a.language.label, 'combobox')).toBe(resend);
    expect(await left(s.data.download, 'link')).toBe(resend);
    expect(await left(s.delete.open, 'button')).toBeLessThanOrEqual(resend + 1);
  });

  test('a deleted account cannot sign in again', async ({ page, context }) => {
    const { email, password } = await registerByApi(page.request);
    await page.goto('/settings/account');

    const danger = page.getByRole('region', { name: a.danger.title });
    await danger.getByRole('button', { name: s.delete.open }).click();
    const dialog = page.getByRole('dialog', { name: s.delete.title });
    await dialog.getByLabel(s.delete.confirmLabel.replace('{word}', s.delete.word)).fill(s.delete.word);
    await dialog.getByLabel(s.delete.passwordLabel).fill(password);
    await dialog.getByRole('button', { name: s.delete.submit }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('status').filter({ hasText: s.delete.done })).toBeVisible();

    await context.clearCookies();
    await page.goto('/login/password');
    await signInWithForm(page, email, password, en.auth.login.submit);
    await expect(formError(page)).toHaveText(en.errors.AUTH_INVALID_CREDENTIALS);
  });
});

test.describe('security', () => {
  test('after a password change the old password no longer signs in', async ({ page, context }) => {
    const { email, password } = await registerByApi(page.request);
    const next = 'another long passphrase';
    await page.goto('/settings/security');
    // The live region by the button is exposed while still empty, so the success line is announced.
    await expect(
      page
        .locator('form')
        .filter({ has: page.getByRole('button', { name: s.password.submit }) })
        .getByRole('status'),
    ).toHaveCount(1);

    await page.getByLabel(en.auth.fields.currentPassword).fill(password);
    await page.getByLabel(en.auth.fields.newPassword, { exact: true }).fill(next);
    await page.getByLabel(en.auth.fields.repeatPassword).fill(next);
    await page.getByRole('button', { name: s.password.submit }).click();
    await expect(page.getByRole('status').filter({ hasText: s.password.changed })).toBeVisible();
    expect((await page.request.get('/api/v1/me')).status()).toBe(200); // this device stays signed in

    await context.clearCookies();
    await page.goto('/login/password');
    await signInWithForm(page, email, password, en.auth.login.submit);
    await expect(formError(page)).toHaveText(en.errors.AUTH_INVALID_CREDENTIALS);
  });

  test('signing out everywhere ends the session of another browser at once', async ({ page, browser }) => {
    const { email, password } = await registerByApi(page.request);
    const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    await asOwnVisitor(other);
    expect((await other.request.post('/api/v1/auth/login', { data: { email, password } })).status()).toBe(
      200,
    );
    expect((await other.request.get('/api/v1/me')).status()).toBe(200);

    await page.goto('/settings/security');
    await page.getByRole('button', { name: s.logoutAll.open }).click();
    await page
      .getByRole('dialog', { name: s.logoutAll.title })
      .getByRole('button', { name: s.logoutAll.submit })
      .click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: en.header.signIn })).toBeVisible();
    expect((await other.request.get('/api/v1/me')).status()).toBe(401);
    await other.close();
  });

  test('Security has three groups, and your data and Delete account are on Account', async ({ page }) => {
    await registerByApi(page.request);
    await page.goto('/settings/security');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      s.password.title,
      en.twoFactor.title,
      s.devices.title,
    ]);
    await expect(page.getByRole('button', { name: en.twoFactor.turnOn })).toBeVisible();
    await expect(page.getByRole('button', { name: s.delete.open })).toHaveCount(0);
    await expect(page.getByRole('link', { name: s.data.download })).toHaveCount(0);
  });
});

test.describe('notifications', () => {
  const t = deals.notifications.email;

  test('a switch saves at once, says Saved on its row, and stays after a reload', async ({ page }) => {
    await registerByApi(page.request);
    await page.goto('/settings/notifications');
    const offers = page.getByRole('switch', { name: t.OFFERS });
    await expect(offers).toBeChecked();
    // Every row's live region is in the accessibility tree before anything is said, so "Saved" is announced.
    for (const name of [t.DEALS, t.OFFERS, t.LISTINGS]) {
      const row = page.locator('li').filter({ has: page.getByRole('switch', { name }) });
      await expect(row.getByRole('status')).toHaveCount(1);
    }
    await expect(page.getByRole('heading', { name: t.alwaysTitle })).toBeVisible();

    await offers.click();
    await expect(offers).not.toBeChecked();
    await expect(page.locator('li').filter({ has: offers }).getByRole('status')).toHaveText(t.saved);
    expect((await (await page.request.get('/api/v1/me/email-preferences')).json()).off).toEqual(['OFFERS']);

    await page.reload();
    await expect(page.getByRole('switch', { name: t.OFFERS })).not.toBeChecked();
  });
});
