import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import { apiError, fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { useSession } from '@/lib/session/SessionProvider';
import { choose } from '@/test/select';
import { AccountSettings } from './AccountSettings';

const replace = vi.fn();
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/settings/account',
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

const a = en.settings.account;

/** The Account page as SettingsScreen mounts it: with the session's user, so a save shows at once. */
function Live() {
  const { user } = useSession();
  return user ? <AccountSettings user={user} /> : null;
}
const none = { status: 'NONE', refusal: null, submittedAt: null, decidedAt: null };

function renderAccount(
  user: ReturnType<typeof testUser>,
  routes: FakeRoutes = {},
  locale: 'en' | 'lv' = 'en',
) {
  const { client, calls } = fakeApi({
    ...meRoute(user),
    'GET /api/v1/me/identity': { status: 200, body: none },
    'GET /api/v1/me/email-change': { status: 200, body: { pending: null } },
    ...routes,
  });
  renderWithSession(<AccountSettings user={user} />, { client, locale });
  return calls;
}

const echo = (user: ReturnType<typeof testUser>): FakeRoutes => ({
  'PATCH /api/v1/me': (body) => ({ status: 200, body: { user: { ...user, ...(body as object) } } }),
});

describe('AccountSettings', () => {
  beforeEach(() => replace.mockClear());

  describe('email', () => {
    it('shows the address, confirmed, with one way to change it', () => {
      renderAccount(testUser({ email: 'anna@example.test', emailVerified: true }));
      const group = screen.getByRole('region', { name: a.basics });
      expect(within(group).getByText('anna@example.test')).toBeVisible();
      expect(within(group).getByText(a.email.confirmed)).toBeVisible();
      expect(within(group).queryByRole('textbox')).toBeNull();
      expect(within(group).queryByRole('button', { name: en.banner.verifyEmail.resend })).toBeNull();
      expect(within(group).getByRole('button', { name: a.email.changeLabel })).toBeVisible();
    });

    it('sends the confirmation again for an unconfirmed address and says so in the row', async () => {
      const user = userEvent.setup();
      const calls = renderAccount(testUser({ emailVerified: false }), {
        'POST /api/v1/auth/resend-verification': { status: 204 },
      });
      expect(screen.getByText(a.email.notConfirmed)).toBeVisible();

      await user.click(screen.getByRole('button', { name: en.banner.verifyEmail.resend }));

      expect(await screen.findByText(en.banner.verifyEmail.sent)).toBeVisible();
      expect(calls.filter((c) => c.path === '/api/v1/auth/resend-verification')).toHaveLength(1);
    });

    it('waits out "too many attempts" with a countdown on the button', async () => {
      const user = userEvent.setup();
      renderAccount(testUser({ emailVerified: false }), {
        'POST /api/v1/auth/resend-verification': {
          ...apiError(429, 'RATE_LIMITED'),
          headers: { 'Retry-After': '30' },
        },
      });
      const button = screen.getByRole('button', { name: en.banner.verifyEmail.resend });
      await user.click(button);
      await waitFor(() => expect(button).toBeDisabled());
      expect(screen.getAllByText(/30 s/).length).toBeGreaterThan(0);
    });
  });

  describe('language', () => {
    it('saves a new language at once and brings the page back in it', async () => {
      const user = userEvent.setup();
      const anna = testUser({ locale: 'en' });
      const calls = renderAccount(anna, echo(anna));

      await choose(user, screen.getByRole('combobox', { name: a.language.label }), 'Latviešu');

      await waitFor(() => expect(replace).toHaveBeenCalledWith('/settings/account', { locale: 'lv' }));
      expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ locale: 'lv' });
    });

    it('when the page already speaks the chosen language, says it was saved in place', async () => {
      const user = userEvent.setup();
      const anna = testUser({ locale: 'en' });
      renderAccount(anna, echo(anna), 'lv');

      await choose(
        user,
        screen.getByRole('combobox', { name: lv.settings.account.language.label }),
        'Latviešu',
      );

      expect(await screen.findByText(lv.settings.account.language.saved)).toBeVisible();
      expect(replace).not.toHaveBeenCalled();
    });

    it('goes back to the old language and says why when saving fails', async () => {
      const user = userEvent.setup();
      renderAccount(testUser({ locale: 'en' }), { 'PATCH /api/v1/me': apiError(500, 'INTERNAL') });
      const combobox = screen.getByRole('combobox', { name: a.language.label });

      await choose(user, combobox, 'Русский');

      expect(await screen.findByRole('alert')).toBeVisible();
      await waitFor(() => expect(combobox).toHaveTextContent('English'));
      expect(combobox).toHaveAttribute('aria-invalid', 'true');
      expect(replace).not.toHaveBeenCalled();
    });
  });

  describe('consents', () => {
    it('are not asked from an account that has given both', () => {
      renderAccount(testUser());
      expect(screen.queryByRole('region', { name: a.consents.title })).toBeNull();
      expect(screen.queryByRole('checkbox', { name: en.identity.adult })).toBeNull();
    });

    it('asks only for the missing tick, insists on it, then saves it and leaves', async () => {
      const user = userEvent.setup();
      const google = testUser({ adultConfirmed: false, dataConsent: true });
      const { client, calls } = fakeApi({
        ...meRoute(google),
        'GET /api/v1/me/identity': { status: 200, body: none },
        // The API keeps a given tick as adultConfirmed / dataConsent.
        'PATCH /api/v1/me': () => ({ status: 200, body: { user: { ...google, adultConfirmed: true } } }),
      });
      renderWithSession(<Live />, { client });
      const group = await screen.findByRole('region', { name: a.consents.title });
      expect(group).toHaveAttribute('id', 'consents');
      expect(within(group).queryByRole('checkbox', { name: /processing/ })).toBeNull();

      await user.click(within(group).getByRole('button', { name: a.consents.save }));
      expect(await within(group).findByText(en.validation.adult)).toBeVisible();
      expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

      await user.click(within(group).getByRole('checkbox', { name: en.identity.adult }));
      await user.click(within(group).getByRole('button', { name: a.consents.save }));

      await waitFor(() => expect(screen.queryByRole('region', { name: a.consents.title })).toBeNull());
      expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ adult: true });
      expect(screen.getByText(a.consents.saved)).toBeVisible();
      // Nobody sent the person here: they stay in the settings.
      expect(replace).not.toHaveBeenCalled();
    });

    describe('asked for by another page (?next=)', () => {
      afterEach(() => window.history.replaceState(null, '', '/'));

      async function giveBoth(next: string) {
        window.history.replaceState(null, '', `/settings/account?next=${encodeURIComponent(next)}#consents`);
        const user = userEvent.setup();
        const google = testUser({ adultConfirmed: false, dataConsent: false });
        const { client } = fakeApi({
          ...meRoute(google),
          'GET /api/v1/me/identity': { status: 200, body: none },
          'PATCH /api/v1/me': () => ({ status: 200, body: { user: testUser() } }),
        });
        renderWithSession(<Live />, { client });
        const group = await screen.findByRole('region', { name: a.consents.title });
        for (const tick of within(group).getAllByRole('checkbox')) await user.click(tick);
        await user.click(within(group).getByRole('button', { name: a.consents.save }));
        expect(await screen.findByText(a.consents.saved)).toBeVisible();
      }

      it('goes back there once both are given', async () => {
        await giveBoth('/listings/drill?from=2026-11-08&to=2026-11-09');
        expect(replace).toHaveBeenCalledExactlyOnceWith('/listings/drill?from=2026-11-08&to=2026-11-09');
      });

      it('never leaves the site', async () => {
        await giveBoth('https://evil.example/');
        expect(replace).not.toHaveBeenCalled();
      });
    });
  });

  it('holds the identity check, its intro no longer sending you elsewhere in the settings', async () => {
    renderAccount(testUser({ identityVerified: false }));
    const group = screen.getByRole('region', { name: en.identityCheck.title });
    expect(group).toHaveAttribute('id', 'identity');
    expect(within(group).getByText(en.identityCheck.intro)).toBeVisible();
    expect(en.identityCheck.intro).not.toMatch(/Settings/);
    expect(lv.identityCheck.intro).not.toMatch(/Iestatījumi/);
    expect(await within(group).findByRole('button', { name: en.identityCheck.submit })).toBeVisible();
  });

  it('offers all my data as one JSON download (GDPR access and portability)', () => {
    renderAccount(testUser());
    const link = screen.getByRole('link', { name: en.settings.security.data.download });
    expect(link).toHaveAttribute('href', '/api/v1/me/export');
    expect(link).toHaveAttribute('download');
  });

  it('puts deleting the account last, apart, in a danger sheet', async () => {
    const user = userEvent.setup();
    const { container } = (() => {
      const { client } = fakeApi({
        ...meRoute(testUser()),
        'GET /api/v1/me/identity': { status: 200, body: none },
      });
      return renderWithSession(<AccountSettings user={testUser()} />, { client });
    })();

    const groups = [...container.querySelectorAll('section')];
    const danger = screen.getByRole('region', { name: a.danger.title });
    expect(groups.at(-1)).toBe(danger);
    expect(danger.querySelector('.border-\\[var\\(--danger\\)\\]')).not.toBeNull();
    const open = within(danger).getByRole('button', { name: en.settings.security.delete.open });
    // Its red edge is a rendered style, checked in e2e/settings.spec.ts (jsdom has no Tailwind).

    await user.click(open);
    expect(screen.getByRole('dialog', { name: en.settings.security.delete.title })).toBeVisible();
  });

  it('has the page heading as the only heavy one: every group is named with a quiet label', () => {
    renderAccount(testUser({ adultConfirmed: false }));
    const labels = screen.getAllByRole('heading', { level: 2 });
    expect(labels.map((h) => h.textContent)).toEqual([
      a.basics,
      a.consents.title,
      en.identityCheck.title,
      en.settings.security.data.title,
      a.danger.title,
    ]);
    for (const h of labels) expect(h).toHaveClass('type-label');
  });
});
