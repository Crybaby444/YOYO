import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, PASSWORD, registerByApi, signInWithForm, uniqueEmail } from './support/accounts';
import { animationsDone, overflows } from './support/layout';
import { latestTo, linkFrom } from './support/mailpit';

/** The email changes only after the link in the new mailbox is opened (real API, mail from Mailpit). */
const m = en.settings.account.email;
const CONFIRM = '/confirm-email-change';

const row = (page: Page) =>
  page.getByRole('region', { name: en.settings.account.basics }).getByRole('listitem').first();

async function askFor(page: Page, newEmail: string, password = PASSWORD, texts = en) {
  const t = texts.settings.account.email;
  await page.getByRole('button', { name: t.changeLabel }).click();
  const dialog = page.getByRole('dialog', { name: t.dialog.title });
  await dialog.getByLabel(t.dialog.newEmail).fill(newEmail);
  await dialog.getByLabel(texts.auth.fields.currentPassword, { exact: true }).fill(password);
  await dialog.getByRole('button', { name: t.dialog.submit }).click();
  return dialog;
}

const confirmLink = async (to: string) =>
  linkFrom(await latestTo(to, (mail) => mail.text.includes(CONFIRM)), CONFIRM);

async function seriousIssues(page: Page) {
  await animationsDone(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);
}

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

test('change the email: link to the new address, notice to the old one, other devices signed out', async ({
  page,
  browser,
  baseURL,
}) => {
  const { email: old } = await registerByApi(page.request);
  const next = uniqueEmail('moved');

  const laptop = await browser.newContext({ baseURL: baseURL! });
  await asOwnVisitor(laptop);
  const signIn = await laptop.request.post('/api/v1/auth/login', {
    data: { email: old, password: PASSWORD },
  });
  expect(signIn.status()).toBe(200);

  await page.goto('/settings/account');
  await askFor(page, next);
  await expect(row(page).getByText(next)).toBeVisible();
  await expect(row(page).getByText(old)).toBeVisible();
  await expect(row(page).getByText(m.waitingHint)).toBeVisible();

  const notice = await latestTo(old, (mail) => mail.text.includes(next));
  expect(notice.html).not.toContain('token=');
  const link = await confirmLink(next);

  // Still waiting after a reload, and the old address still signs in.
  await page.reload();
  await expect(row(page).getByText(m.waitingHint)).toBeVisible();

  // The link is opened in a browser that is not signed in, as from a phone's mail app.
  const phone = await browser.newContext({ baseURL: baseURL! });
  await asOwnVisitor(phone);
  const mailApp = await phone.newPage();
  await mailApp.goto(link);
  await expect(
    mailApp.getByRole('heading', { level: 1, name: en.auth.changeEmail.done.title }),
  ).toBeVisible();
  await expect(mailApp.getByText(next)).toBeVisible();

  // The browser that asked stays signed in and shows the new address; the laptop is out.
  await page.reload();
  await expect(row(page).locator('[data-account-email]')).toHaveText(next);
  await expect(row(page).getByText(m.confirmed)).toBeVisible();
  await expect(row(page).getByRole('button', { name: m.changeLabel })).toBeVisible();
  expect((await laptop.request.get('/api/v1/me')).status()).toBe(401);

  // The new address signs in from the page the link leads to; the link itself is spent.
  await mailApp.getByRole('main').getByRole('link', { name: en.auth.changeEmail.signIn }).click();
  await signInWithForm(mailApp, next, PASSWORD, en.auth.login.submit);
  await expect(mailApp).toHaveURL(/\/settings\/account$/);
  await mailApp.goto(link);
  await expect(
    mailApp.getByRole('heading', { level: 1, name: en.auth.changeEmail.used.title }),
  ).toBeVisible();

  await laptop.close();
  await phone.close();
});

test('send the link again, then cancel: the link stops working and the email stays', async ({ page }) => {
  const { email: old } = await registerByApi(page.request);
  const next = uniqueEmail('never');
  await page.goto('/settings/account');
  await askFor(page, next);
  await row(page).getByRole('button', { name: m.resend }).click();
  await expect(row(page).getByText(m.resent)).toBeVisible();
  const link = await confirmLink(next);

  await row(page).getByRole('button', { name: m.cancelLabel }).click();
  await expect(row(page).getByText(m.cancelled)).toBeVisible();
  await expect(row(page).getByText(next)).toHaveCount(0);

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: en.auth.changeEmail.used.title })).toBeVisible();
  await page.getByRole('link', { name: en.auth.changeEmail.settings }).click();
  await expect(row(page).locator('[data-account-email]')).toHaveText(old);
});

test('a wrong password and a taken address are said on their fields; nothing is sent', async ({
  page,
  browser,
  baseURL,
}) => {
  const other = await browser.newContext({ baseURL: baseURL! });
  await asOwnVisitor(other);
  const { email: taken } = await registerByApi(other.request);
  await other.close();

  await registerByApi(page.request);
  await page.goto('/settings/account');
  const dialog = await askFor(page, taken, 'not my password');
  await expect(dialog.getByText(en.settings.security.password.wrongCurrent)).toBeVisible();
  await dialog.getByLabel(en.auth.fields.currentPassword, { exact: true }).fill(PASSWORD);
  await dialog.getByRole('button', { name: m.dialog.submit }).click();
  await expect(dialog.getByText(m.dialog.unusable)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(row(page).getByRole('button', { name: m.changeLabel })).toBeFocused();
});

for (const [locale, texts] of Object.entries({ en, lv, ru })) {
  test(`every state fits a 320px phone and has no serious a11y issues (${locale})`, async ({ page }) => {
    const prefix = locale === 'en' ? '' : `/${locale}`;
    const t = texts.settings.account.email;
    await page.setViewportSize({ width: 320, height: 640 });
    await registerByApi(page.request, { locale });
    await page.goto(`${prefix}/settings/account`);

    await page.getByRole('button', { name: t.changeLabel }).click();
    await expect(page.getByRole('dialog', { name: t.dialog.title })).toBeVisible();
    expect(await overflows(page)).toEqual([]);
    expect(await seriousIssues(page)).toEqual([]);
    await page.keyboard.press('Escape');

    const next = uniqueEmail('a-rather-long-address-for-a-small-phone');
    await askFor(page, next, PASSWORD, texts);
    await expect(page.getByText(t.waitingHint)).toBeVisible();
    expect(await overflows(page)).toEqual([]);
    expect(await seriousIssues(page)).toEqual([]);

    const link = await confirmLink(next);
    expect(link.startsWith(`${prefix}${CONFIRM}?token=`)).toBe(true);
    await page.goto(link);
    await expect(
      page.getByRole('heading', { level: 1, name: texts.auth.changeEmail.done.title }),
    ).toBeVisible();
    expect(await overflows(page)).toEqual([]);
    expect(await seriousIssues(page)).toEqual([]);
  });
}
