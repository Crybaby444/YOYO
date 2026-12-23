import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { apiError, fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { SecuritySettings } from './SecuritySettings';

const replace = vi.fn();
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/settings/security',
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

const s = en.settings.security;

function renderSecurity(
  user: ReturnType<typeof testUser>,
  routes: FakeRoutes = {},
  locale: 'en' | 'ru' = 'en',
) {
  const { client, calls } = fakeApi({
    ...meRoute(user),
    'GET /api/v1/auth/providers': { status: 200, body: { google: true, phone: false } },
    ...routes,
  });
  renderWithSession(<SecuritySettings user={user} />, { client, locale });
  return calls;
}

describe('SecuritySettings', () => {
  beforeEach(() => replace.mockClear());

  it('has three groups, password, two-step sign-in and devices, each named once (A-T-049 §5.4)', async () => {
    renderSecurity(testUser(), { 'GET /api/v1/me/two-factor': { status: 200, body: { enabled: false } } });
    const groups = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(groups).toEqual([s.password.title, en.twoFactor.title, s.devices.title]);
    // Your data and deleting the account moved to Settings → Account.
    expect(screen.queryByRole('link', { name: s.data.download })).toBeNull();
    expect(screen.queryByRole('button', { name: s.delete.open })).toBeNull();
    // No heading says what its button says.
    await screen.findByRole('button', { name: en.twoFactor.turnOn });
    const buttons = screen.getAllByRole('button').map((b) => b.textContent?.trim().toLowerCase());
    for (const g of groups) expect(buttons).not.toContain(g?.toLowerCase());
  });

  it('changes the password with the current one', async () => {
    const user = userEvent.setup();
    const calls = renderSecurity(testUser(), {
      'POST /api/v1/me/password': { status: 200, body: { user: testUser() } },
    });

    await user.type(screen.getByLabelText(en.auth.fields.currentPassword), 'correct horse');
    await user.type(
      screen.getByLabelText(en.auth.fields.newPassword, { exact: true }),
      'a brand new passphrase',
    );
    await user.type(screen.getByLabelText(en.auth.fields.repeatPassword), 'a brand new passphrase');
    await user.click(screen.getByRole('button', { name: s.password.submit }));

    // Said beside the button (a live region), not as a toast; the fields are emptied.
    const said = await screen.findByText(s.password.changed);
    expect(said.closest('[role="status"]')).not.toBeNull();
    expect(screen.getByLabelText(en.auth.fields.currentPassword)).toHaveValue('');
    expect(calls.find((c) => c.path === '/api/v1/me/password')?.body).toEqual({
      currentPassword: 'correct horse',
      newPassword: 'a brand new passphrase',
    });
  });

  it('marks a wrong current password at that field', async () => {
    const user = userEvent.setup();
    renderSecurity(testUser(), { 'POST /api/v1/me/password': apiError(401, 'AUTH_INVALID_CREDENTIALS') });

    await user.type(screen.getByLabelText(en.auth.fields.currentPassword), 'nope');
    await user.type(
      screen.getByLabelText(en.auth.fields.newPassword, { exact: true }),
      'a brand new passphrase',
    );
    await user.type(screen.getByLabelText(en.auth.fields.repeatPassword), 'a brand new passphrase');
    await user.click(screen.getByRole('button', { name: s.password.submit }));

    const current = screen.getByLabelText(en.auth.fields.currentPassword);
    await waitFor(() =>
      expect(current).toHaveAccessibleDescription(expect.stringContaining(s.password.wrongCurrent)),
    );
  });

  it('for a Google-only account explains there is no password instead of the form (Review Focus 4)', () => {
    renderSecurity(testUser({ hasPassword: false }));
    expect(screen.getByText(s.password.google)).toBeVisible();
    expect(screen.queryByLabelText(en.auth.fields.currentPassword)).toBeNull();
    expect(screen.getByText(en.twoFactor.needPassword)).toBeVisible();
  });

  it('signs out everywhere after confirming in a dialog', async () => {
    const user = userEvent.setup();
    const calls = renderSecurity(testUser(), { 'POST /api/v1/auth/logout-all': { status: 204 } });

    await user.click(screen.getByRole('button', { name: s.logoutAll.open }));
    const dialog = screen.getByRole('dialog', { name: s.logoutAll.title });
    await user.click(within(dialog).getByRole('button', { name: s.logoutAll.submit }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(calls.some((c) => c.path === '/api/v1/auth/logout-all')).toBe(true);
  });

  it('does not offer phone confirmation while the deployment has no SMS', async () => {
    renderSecurity(testUser());
    await waitFor(() => expect(screen.getByRole('button', { name: s.logoutAll.open })).toBeVisible());
    expect(screen.queryByRole('heading', { name: /phone/i })).toBeNull();
    expect(document.querySelector('input[type="tel"]')).toBeNull();
  });
});
