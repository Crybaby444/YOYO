import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { apiError, fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ConfirmEmailChangeView } from './ConfirmEmailChangeView';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/confirm-email-change',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const m = en.auth.changeEmail;
const CONFIRM = 'POST /api/v1/auth/confirm-email-change';
const SIGN_IN = '/login?next=%2Fsettings%2Faccount';

function renderView(token: string | null, routes: FakeRoutes = {}, signedIn = false) {
  const { client, calls } = fakeApi({ ...meRoute(signedIn ? testUser() : null), ...routes });
  renderWithSession(<ConfirmEmailChangeView token={token} />, { client, hasSession: signedIn });
  return calls.filter.bind(calls, (c) => `${c.method} ${c.path}` === CONFIRM);
}

describe('ConfirmEmailChangeView', () => {
  it('uses the link once and names the new address; signed out, the way on is to sign in', async () => {
    const asked = renderView('c-1', { [CONFIRM]: { status: 200, body: { email: 'new@mail.lv' } } });
    const title = await screen.findByRole('heading', { name: m.done.title });
    await waitFor(() => expect(title).toHaveFocus());
    expect(screen.getByText(/new@mail\.lv/)).toBeVisible();
    expect(screen.getByRole('link', { name: m.signIn })).toHaveAttribute('href', SIGN_IN);
    expect(asked()).toHaveLength(1);
    expect(asked()[0]?.body).toEqual({ token: 'c-1' });
  });

  it('signed in, the way on is the account settings', async () => {
    renderView('c-2', { [CONFIRM]: { status: 200, body: { email: 'new@mail.lv' } } }, true);
    await screen.findByRole('heading', { name: m.done.title });
    expect(await screen.findByRole('link', { name: m.settings })).toHaveAttribute(
      'href',
      '/settings/account',
    );
  });

  it.each([
    ['used', apiError(410, 'TOKEN_USED')],
    ['expired', apiError(410, 'TOKEN_EXPIRED')],
    ['invalid', apiError(400, 'VALIDATION_FAILED', { fields: { token: 'x' } })],
    ['taken', apiError(409, 'AUTH_EMAIL_TAKEN')],
  ] as const)('explains a link that is %s', async (problem, reply) => {
    renderView(`c-${problem}`, { [CONFIRM]: reply });
    expect(await screen.findByRole('heading', { name: m[problem].title })).toBeVisible();
    expect(screen.getByText(m[problem].body)).toBeVisible();
  });

  it('treats a missing token like a broken link, without asking the API', async () => {
    const asked = renderView(null);
    expect(await screen.findByRole('heading', { name: m.invalid.title })).toBeVisible();
    expect(asked()).toHaveLength(0);
  });

  it('offers to try again when the API cannot be reached, and then succeeds', async () => {
    const user = userEvent.setup();
    let up = false;
    renderView('c-3', {
      [CONFIRM]: () => (up ? { status: 200, body: { email: 'new@mail.lv' } } : apiError(500, 'INTERNAL')),
    });
    const retry = await screen.findByRole('button', { name: m.retry });
    up = true;
    await user.click(retry);
    expect(await screen.findByRole('heading', { name: m.done.title })).toBeVisible();
  });
});
