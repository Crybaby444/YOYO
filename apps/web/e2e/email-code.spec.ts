import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, formError, registerByApi, uniqueEmail } from './support/accounts';
import { latestTo } from './support/mailpit';
import { animationsDone } from './support/layout';

/**
 * Sign in and sign up with a code from the email, against the real API and the local Mailpit (no mail
 * leaves the machine): one flow, Email · Code · About you · ID, for new and existing people, in every language,
 * on a phone and a computer, in both themes, with no serious accessibility issues on any step.
 */
const LANGUAGES = {
  en: { m: en, prefix: '' },
  lv: { m: lv, prefix: '/lv' },
  ru: { m: ru, prefix: '/ru' },
} as const;
type Lang = keyof typeof LANGUAGES;

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

/** The 6-digit code of the newest sign-in email to `email` (it is in the subject). */
async function codeFor(email: string): Promise<string> {
  const mail = await latestTo(email, (m) => /\b\d{6}\b/.test(m.subject));
  return /\b(\d{6})\b/.exec(mail.subject)![1]!;
}

async function noSeriousA11yIssues(page: Page, step: string) {
  await animationsDone(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${step}: ${v.id} ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
}

async function currentStep(page: Page) {
  return page.locator('[aria-current="step"]');
}

for (const lang of Object.keys(LANGUAGES) as Lang[]) {
  for (const [width, scheme] of [
    [390, 'dark'],
    [1440, 'light'],
  ] as const) {
    test.describe(`${lang} at ${width}px, ${scheme}`, () => {
      test.use({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme: scheme });

      test('a new person: email → code → about you → ID offer → later goes to next, signed in', async ({
        page,
      }) => {
        const { m, prefix } = LANGUAGES[lang];
        const f = m.auth.flow;
        const email = uniqueEmail('code-new');
        await page.goto(`${prefix}/register?next=%2Flistings%2Fnew`);

        // A focused frame: no site header or footer, the wordmark, the language and ✕.
        await expect(page.locator('[data-site-header]')).toHaveCount(0);
        await expect(page.locator('footer')).toHaveCount(0);
        await expect(page.getByRole('heading', { level: 1, name: f.email.title })).toBeVisible();
        await expect(await currentStep(page)).toContainText(f.steps.email);
        await noSeriousA11yIssues(page, 'email');

        await page.getByLabel(m.auth.fields.email).fill(email);
        await page.getByRole('button', { name: f.email.submit }).click();

        await expect(page).toHaveURL(/[?&]step=code/);
        await expect(page.getByRole('heading', { level: 1, name: f.code.title })).toBeVisible();
        await expect(page.getByText(email, { exact: true })).toBeVisible();
        await expect(await currentStep(page)).toContainText(f.steps.code);
        const field = page.getByLabel(f.code.label);
        await expect(field).toHaveAttribute('autocomplete', 'one-time-code');
        await expect(field).toHaveAttribute('inputmode', 'numeric');
        await expect(page.locator('[data-resend="waiting"]')).toBeVisible();
        await noSeriousA11yIssues(page, 'code');

        const code = await codeFor(email);
        // Pasted with a space, as people copy it: all six boxes fill and it is sent at once.
        await field.fill(`${code.slice(0, 3)} ${code.slice(3)}`);

        await expect(page).toHaveURL(/[?&]step=about/);
        await expect(page.getByRole('heading', { level: 1, name: f.about.title })).toBeVisible();
        await expect(await currentStep(page)).toContainText(f.steps.about);
        await noSeriousA11yIssues(page, 'about');
        await page.getByLabel(f.about.firstName, { exact: true }).fill('Anna');
        await page.getByLabel(f.about.lastName, { exact: true }).fill('Bērziņa');
        await page.getByRole('checkbox', { name: m.identity.adult }).check();
        // The second tick: the terms and the privacy policy, each a link.
        await page.getByRole('checkbox').nth(1).check();
        await page.getByRole('button', { name: f.about.submit }).click();

        await expect(page).toHaveURL(/[?&]step=id/);
        await expect(page.getByRole('heading', { level: 1, name: f.id.title })).toBeVisible();
        await expect(page.locator('[data-account-ready]')).toContainText('Anna');
        await expect(await currentStep(page)).toContainText(f.steps.id);
        await expect(page.getByRole('link', { name: f.id.now })).toHaveAttribute(
          'href',
          `${prefix}/verify-identity?next=%2Flistings%2Fnew`,
        );
        await noSeriousA11yIssues(page, 'id');

        const me = await (await page.request.get('/api/v1/me')).json();
        expect(me.user).toMatchObject({
          email,
          name: 'Anna Bērziņa',
          emailVerified: true,
          hasPassword: false,
          adultConfirmed: true,
          dataConsent: true,
          locale: lang,
        });

        // The pointer stays where "Create account" was; the button under it would lift on hover.
        await page.mouse.move(0, 0);
        await page.getByRole('link', { name: f.id.skip }).click();
        await expect(page).toHaveURL(new RegExp(`${prefix}/listings/new$`));
      });
    });
  }
}

test.describe('an existing account', () => {
  test('signs in with the code and lands on next; the email says nothing about an account', async ({
    page,
    context,
  }) => {
    const { email } = await registerByApi(page.request);
    await context.clearCookies();
    await asOwnVisitor(context);
    await page.goto('/login?next=%2Fsettings');
    await page.getByLabel(en.auth.fields.email).fill(email);
    await page.getByRole('button', { name: en.auth.flow.email.submit }).click();
    await expect(page.getByRole('heading', { level: 1, name: en.auth.flow.code.title })).toBeVisible();

    const mail = await latestTo(email, (m) => /\b\d{6}\b/.test(m.subject));
    expect(mail.subject).toMatch(/^Your Yoyo code: \d{6}$/);
    await page.getByLabel(en.auth.flow.code.label).fill(/\b(\d{6})\b/.exec(mail.subject)![1]!);

    // /settings opens its first section.
    await expect(page).toHaveURL(/\/settings(\/profile)?$/);
    expect((await page.request.get('/api/v1/me')).status()).toBe(200);
  });

  test('a wrong code says how many tries are left; “change it” goes back with the address kept', async ({
    page,
  }) => {
    const email = uniqueEmail('code-wrong');
    await page.goto('/login');
    await page.getByLabel(en.auth.fields.email).fill(email);
    await page.getByRole('button', { name: en.auth.flow.email.submit }).click();
    const code = await codeFor(email);
    const wrong = code === '000000' ? '111111' : '000000';
    await page.getByLabel(en.auth.flow.code.label).fill(wrong);
    await expect(formError(page)).toHaveText('That code is not right. 4 tries left.');
    await expect(page.getByLabel(en.auth.flow.code.label)).toHaveValue('');

    await page.getByRole('button', { name: en.auth.flow.code.change }).click();
    await expect(page.getByRole('heading', { level: 1, name: en.auth.flow.email.title })).toBeVisible();
    await expect(page.getByLabel(en.auth.fields.email)).toHaveValue(email);
    // The browser's Back and Forward move between the steps too.
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: en.auth.flow.code.title })).toBeVisible();
  });

  test('the code step survives a reload; the password stays one link away', async ({ page }) => {
    const email = uniqueEmail('code-reload');
    await page.goto('/login?next=%2Fsettings');
    await page.getByLabel(en.auth.fields.email).fill(email);
    await page.getByRole('button', { name: en.auth.flow.email.submit }).click();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(email, { exact: true })).toBeVisible();

    await page.getByRole('link', { name: en.auth.flow.email.password }).click();
    await expect(page).toHaveURL(/\/login\/password\?next=%2Fsettings$/);
    await expect(page.getByRole('heading', { level: 1, name: en.auth.login.title })).toBeVisible();
    await expect(page.getByLabel(en.auth.fields.password, { exact: true })).toBeVisible();
  });

  test('✕ leaves the flow for next', async ({ page }) => {
    await page.goto('/login?next=%2Ffaq');
    await page.getByRole('link', { name: en.auth.flow.close }).click();
    await expect(page).toHaveURL(/\/faq$/);
  });
});
