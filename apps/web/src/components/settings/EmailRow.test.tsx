import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EmailChange, PublicUser } from '@yoyo/shared';
import en from '../../../messages/en.json';
import { useSession } from '@/lib/session/SessionProvider';
import { apiError, fakeApi, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { EmailRow } from './EmailRow';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/settings/account',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const m = en.settings.account.email;
const CHANGE = '/api/v1/me/email-change';
const NEW = 'new@mail.lv';
const waiting: EmailChange = { pending: { email: NEW, expiresAt: '2026-12-12T10:00:00.000Z' } };
const nothing: EmailChange = { pending: null };

function Live() {
  const { user } = useSession();
  return user ? (
    <ul>
      <EmailRow user={user} />
    </ul>
  ) : null;
}

/** The row on a small stand-in for the API: what is waiting, and who I am, can change between requests. */
async function renderRow({
  user = {},
  change = nothing,
  routes = {},
}: { user?: Partial<PublicUser>; change?: EmailChange; routes?: FakeRoutes } = {}) {
  const server = { user: testUser(user), change };
  const { client, calls } = fakeApi({
    'GET /api/v1/me': () => ({ status: 200, body: { user: server.user } }),
    [`GET ${CHANGE}`]: () => ({ status: 200, body: server.change }),
    [`POST ${CHANGE}`]: () => ({ status: 200, body: (server.change = waiting) }),
    [`POST ${CHANGE}/resend`]: () => ({ status: 200, body: waiting }),
    [`DELETE ${CHANGE}`]: () => {
      server.change = nothing;
      return { status: 204 };
    },
    ...routes,
  });
  renderWithSession(<Live />, { client });
  await screen.findByText(server.user.email);
  return {
    calls,
    server,
    sent: (method: string, path = CHANGE) => calls.filter((c) => c.method === method && c.path === path),
  };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  const button = await screen.findByRole('button', { name: m.changeLabel });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
  return screen.getByRole('dialog', { name: m.dialog.title });
}

async function fill(user: ReturnType<typeof userEvent.setup>, email = NEW, password = 'correct horse') {
  const dialog = await openDialog(user);
  await user.type(within(dialog).getByLabelText(m.dialog.newEmail), email);
  await user.type(within(dialog).getByLabelText(en.auth.fields.currentPassword), password);
  await user.click(within(dialog).getByRole('button', { name: m.dialog.submit }));
  return dialog;
}

describe('EmailRow', () => {
  it('asks for the new address and the password, then waits: the old address stays on top', async () => {
    const user = userEvent.setup();
    const { sent } = await renderRow();
    await fill(user);

    expect(await screen.findByText(NEW)).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent('POST')[0]?.body).toEqual({ newEmail: NEW, password: 'correct horse' });
    expect(screen.getByText('anna@mail.lv')).toBeVisible();
    expect(screen.getByText(m.waitingHint)).toBeVisible();
    expect(screen.queryByRole('button', { name: m.changeLabel })).toBeNull();
    // The button that opened the dialog is gone: the focus goes to what the row says now, not to the page.
    await waitFor(() => expect(document.activeElement).toHaveTextContent(NEW));
  });

  it('stops your own address and a bad one before asking the API', async () => {
    const user = userEvent.setup();
    const { sent } = await renderRow();
    const dialog = await fill(user, ' Anna@Mail.lv ');
    expect(await within(dialog).findByText(m.dialog.same)).toBeVisible();
    const field = within(dialog).getByLabelText(m.dialog.newEmail);
    await user.clear(field);
    await user.type(field, 'nope');
    expect(await within(dialog).findByText(en.validation.email)).toBeVisible();
    expect(sent('POST')).toHaveLength(0);
  });

  it('says a taken address cannot be used, without saying why', async () => {
    const user = userEvent.setup();
    await renderRow({
      routes: { [`POST ${CHANGE}`]: apiError(400, 'VALIDATION_FAILED', { fields: { newEmail: 'x' } }) },
    });
    const dialog = await fill(user);
    expect(await within(dialog).findByText(m.dialog.unusable)).toBeVisible();
    expect(m.dialog.unusable).not.toMatch(/taken|exist|account/i);
  });

  it('marks a wrong password on its field', async () => {
    const user = userEvent.setup();
    await renderRow({ routes: { [`POST ${CHANGE}`]: apiError(401, 'AUTH_INVALID_CREDENTIALS') } });
    const dialog = await fill(user);
    expect(await within(dialog).findByText(en.settings.security.password.wrongCurrent)).toBeVisible();
    expect(within(dialog).getByLabelText(en.auth.fields.currentPassword)).toHaveFocus();
  });

  it('asks for the code when two-step sign-in is on', async () => {
    const user = userEvent.setup();
    const { sent } = await renderRow({
      routes: {
        [`POST ${CHANGE}`]: (body) => {
          const { code } = body as { code?: string };
          if (!code) return apiError(401, 'AUTH_CODE_REQUIRED');
          return code === '123456' ? { status: 200, body: waiting } : apiError(401, 'AUTH_CODE_INVALID');
        },
      },
    });
    const dialog = await fill(user);
    const code = await within(dialog).findByLabelText(en.auth.login.code);
    const submit = within(dialog).getByRole('button', { name: m.dialog.submit });

    await user.click(submit);
    expect(await within(dialog).findByText(en.validation.required)).toBeVisible();
    await user.type(code, '000000');
    await user.click(submit);
    expect(await within(dialog).findByText(m.dialog.wrongCode)).toBeVisible();
    await user.clear(code);
    await user.type(code, '123456');
    await user.click(submit);

    expect(await screen.findByText(NEW)).toBeVisible();
    expect(sent('POST').at(-1)?.body).toMatchObject({ code: '123456' });
  });

  it('an account without a password is offered the link to set one', async () => {
    const user = userEvent.setup();
    const { sent } = await renderRow({
      user: { hasPassword: false },
      routes: { 'POST /api/v1/auth/forgot-password': { status: 202 } },
    });
    const dialog = await openDialog(user);
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: m.noPassword.submit }));
    expect(await within(dialog).findByText(m.noPassword.sent)).toBeVisible();
    expect(sent('POST', '/api/v1/auth/forgot-password')[0]?.body).toEqual({ email: 'anna@mail.lv' });
  });

  it('sends the link again and says so; waits out the limit with a countdown', async () => {
    const user = userEvent.setup();
    let times = 0;
    await renderRow({
      change: waiting,
      routes: {
        [`POST ${CHANGE}/resend`]: () =>
          (times += 1) === 1
            ? { status: 200, body: waiting }
            : { ...apiError(429, 'RATE_LIMITED'), headers: { 'Retry-After': '40' } },
      },
    });
    const again = await screen.findByRole('button', { name: m.resend });
    await user.click(again);
    expect(await screen.findByText(m.resent)).toBeVisible();
    await user.click(again);
    await waitFor(() => expect(again).toBeDisabled());
    expect(screen.getAllByText(/40 s/).length).toBeGreaterThan(0);
  });

  it.each([
    [429, 'MAIL_DAY_LIMIT'],
    [503, 'MAIL_UNAVAILABLE'],
  ] as const)(
    'says why no link can be sent (%i %s), without advice on signing in: the person is signed in',
    async (status, code) => {
      const user = userEvent.setup();
      await renderRow({
        user: { emailVerified: false },
        change: waiting,
        routes: {
          [`POST ${CHANGE}/resend`]: apiError(status, code),
          [`POST ${CHANGE}`]: apiError(status, code),
        },
      });
      await user.click(await screen.findByRole('button', { name: m.resend }));
      expect(await screen.findByText(en.errors[code])).not.toHaveTextContent(/sign in/i);
      await user.click(screen.getByRole('button', { name: m.cancelLabel })); // then ask anew
      const dialog = await fill(user);
      expect(await within(dialog).findByText(en.errors[code])).toBeVisible();
    },
  );

  it('cancels the change: the row is as before and says nothing changed', async () => {
    const user = userEvent.setup();
    const { sent } = await renderRow({ change: waiting });
    await user.click(await screen.findByRole('button', { name: m.cancelLabel }));
    expect(await screen.findByText(m.cancelled)).toBeVisible();
    expect(sent('DELETE')).toHaveLength(1);
    expect(screen.queryByText(NEW)).toBeNull();
    expect(screen.getByRole('button', { name: m.changeLabel })).toBeVisible();
  });

  it('shows the new address after the link was opened elsewhere and the person comes back', async () => {
    const { server } = await renderRow({ change: waiting });
    await screen.findByText(NEW);
    server.user = testUser({ email: NEW });
    server.change = nothing;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(screen.queryByText('anna@mail.lv')).toBeNull());
    expect(screen.getByText(NEW)).toBeVisible();
    expect(screen.queryByText(m.waitingHint)).toBeNull();
    focusManager.setFocused(undefined);
  });
});
