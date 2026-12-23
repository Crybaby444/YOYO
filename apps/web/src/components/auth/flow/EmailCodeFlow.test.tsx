import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../../messages/en.json';
import { apiError, fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { EmailCodeFlow } from './EmailCodeFlow';
import { readFlow, writeFlow } from './flow-state';

const push = vi.fn();
const replace = vi.fn();
// One object, as the real router is. With a new one at every render the countdown of step 2 starts anew each
// time, and on a busy machine it never stops rendering.
const router = { replace, push, refresh: vi.fn() };
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/login',
  useRouter: () => router,
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/login',
  useSearchParams: () => new URLSearchParams(),
}));

const f = en.auth.flow;

function renderFlow(step: 'email' | 'code' | 'about' | 'id', routes: FakeRoutes = {}, signedIn = false) {
  const { client, calls } = fakeApi({
    ...meRoute(signedIn ? testUser({ name: 'Anna Ozola' }) : null),
    'GET /api/v1/auth/providers': { status: 200, body: { google: false, apple: false, phone: false } },
    ...routes,
  });
  renderWithSession(<EmailCodeFlow step={step} next="/listings/new" oauthError={null} />, {
    client,
    hasSession: signedIn,
  });
  return calls;
}

const codeField = () => screen.getByLabelText(f.code.label);

describe('EmailCodeFlow', () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
    sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('step 1 shows the stepper, sends a code in the page’s language and moves to step 2, keeping next', async () => {
    const user = userEvent.setup();
    const calls = renderFlow('email', { 'POST /api/v1/auth/email-code': { status: 202 } });
    const steps = screen.getByRole('navigation', { name: f.steps.label });
    expect(steps).toHaveTextContent(f.steps.email);
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent(`1${f.steps.email}`);

    await user.type(screen.getByLabelText(en.auth.fields.email), ' Anna@Mail.lv ');
    await user.click(screen.getByRole('button', { name: f.email.submit }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/login?step=code&next=%2Flistings%2Fnew', expect.anything()),
    );
    expect(calls.find((c) => c.path === '/api/v1/auth/email-code')?.body).toEqual({
      email: 'anna@mail.lv',
      locale: 'en',
    });
    expect(readFlow()).toMatchObject({ email: 'anna@mail.lv' });
  });

  it.each([
    [503, 'MAIL_UNAVAILABLE'],
    [429, 'MAIL_DAY_LIMIT'],
  ] as const)(
    'step 1 says so when no code can be sent (%i %s) and stays, with the password way open',
    async (status, code) => {
      const user = userEvent.setup();
      renderFlow('email', { 'POST /api/v1/auth/email-code': apiError(status, code) });
      await user.type(screen.getByLabelText(en.auth.fields.email), 'anna@mail.lv');
      await user.click(screen.getByRole('button', { name: f.email.submit }));
      expect(await screen.findByText(`${en.errors[code]} ${en.errors.otherSignIn}`)).toBeInTheDocument();
      expect(push).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: f.email.submit })).toBeEnabled();
      expect(screen.getByRole('link', { name: f.email.password })).toBeVisible();
    },
  );

  it('is titled once for both cases and shows, beside the form, what happens at every step (T-123)', () => {
    renderFlow('email');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(f.email.title);
    const steps = screen.getByRole('navigation', { name: f.steps.label });
    const hints = Array.from(steps.querySelectorAll('[data-step-hint]'), (el) => el.textContent);
    expect(hints).toEqual([f.steps.hint.email, f.steps.hint.code, f.steps.hint.about, f.steps.hint.id]);
  });

  it('step 2 names the address in its line with “Change” beside it, back to step 1 (T-123)', async () => {
    writeFlow({ email: 'anna@mail.lv', sentAt: Date.now() });
    renderFlow('code');
    const change = await screen.findByRole('button', { name: f.code.change });
    expect(change.closest('p')).toHaveTextContent('anna@mail.lv');
    await userEvent.setup().click(change);
    expect(push).toHaveBeenCalledWith('/login?next=%2Flistings%2Fnew', expect.anything());
  });

  it('step 1 keeps password sign-in one link away', () => {
    renderFlow('email');
    expect(screen.getByRole('link', { name: f.email.password })).toHaveAttribute(
      'href',
      '/login/password?next=%2Flistings%2Fnew',
    );
  });

  it('step 2 signs an existing account in and goes to next', async () => {
    writeFlow({ email: 'anna@mail.lv', sentAt: Date.now() });
    const calls = renderFlow('code', {
      'POST /api/v1/auth/email-code/verify': { status: 200, body: { status: 'signed-in', user: testUser() } },
    });
    expect(await screen.findByText('anna@mail.lv')).toBeInTheDocument();
    fireEvent.change(codeField(), { target: { value: '482916' } });

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/listings/new'));
    expect(calls.find((c) => c.path === '/api/v1/auth/email-code/verify')?.body).toEqual({
      email: 'anna@mail.lv',
      code: '482916',
    });
    expect(readFlow()).toBeNull();
  });

  it('step 2 sends a new address on to step 3 with its ticket', async () => {
    writeFlow({ email: 'new@mail.lv', sentAt: Date.now() });
    renderFlow('code', {
      'POST /api/v1/auth/email-code/verify': {
        status: 200,
        body: { status: 'new', ticket: 'tkt', expiresAt: new Date(Date.now() + 1_800_000).toISOString() },
      },
    });
    fireEvent.change(await screen.findByLabelText(f.code.label), { target: { value: '123456' } });
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/login?step=about&next=%2Flistings%2Fnew', expect.anything()),
    );
    expect(readFlow()).toMatchObject({ email: 'new@mail.lv', ticket: 'tkt' });
  });

  it('step 2 says how many tries are left after a wrong code and empties the boxes', async () => {
    writeFlow({ email: 'anna@mail.lv', sentAt: Date.now() });
    renderFlow('code', {
      'POST /api/v1/auth/email-code/verify': apiError(400, 'AUTH_CODE_INVALID', {
        details: { attemptsLeft: 3 },
      }),
    });
    fireEvent.change(await screen.findByLabelText(f.code.label), { target: { value: '000000' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('That code is not right. 3 tries left.');
    expect(codeField()).toHaveValue('');
  });

  it('step 2 asks for the authenticator code when two-step sign-in is on, then signs in with both', async () => {
    writeFlow({ email: 'anna@mail.lv', sentAt: Date.now() });
    const calls = renderFlow('code', {
      'POST /api/v1/auth/email-code/verify': (body) =>
        (body as { totp?: string }).totp
          ? { status: 200, body: { status: 'signed-in', user: testUser() } }
          : apiError(401, 'AUTH_CODE_REQUIRED'),
    });
    fireEvent.change(await screen.findByLabelText(f.code.label), { target: { value: '482916' } });
    const app = await screen.findByLabelText(f.totp.label);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(f.totp.title);
    fireEvent.change(app, { target: { value: '111222' } });
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/listings/new'));
    expect(calls.filter((c) => c.path === '/api/v1/auth/email-code/verify').at(-1)?.body).toEqual({
      email: 'anna@mail.lv',
      code: '482916',
      totp: '111222',
    });
  });

  it('step 2 counts down before a new code can be sent, then sends one', async () => {
    writeFlow({ email: 'anna@mail.lv', sentAt: Date.now() - 59_000 });
    const calls = renderFlow('code', { 'POST /api/v1/auth/email-code': { status: 202 } });
    expect(await screen.findByText(/New code in \d+ s/)).toBeInTheDocument();
    const again = await screen.findByRole('button', { name: f.code.resend }, { timeout: 3000 });
    await userEvent.setup().click(again);
    expect(await screen.findByText(f.code.resent)).toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/api/v1/auth/email-code')).toHaveLength(1);
  });

  it('step 2 without an address goes back to step 1', async () => {
    renderFlow('code');
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/login?next=%2Flistings%2Fnew', expect.anything()),
    );
  });

  it('step 3 creates the account from first and last name and the two ticks, then offers the ID check', async () => {
    const user = userEvent.setup();
    writeFlow({ email: 'new@mail.lv', sentAt: Date.now(), ticket: 'tkt', ticketExpiresAt: null });
    const calls = renderFlow('about', {
      'POST /api/v1/auth/email-code/register': {
        status: 201,
        body: { user: testUser({ name: 'Anna Ozola' }) },
      },
    });
    await user.type(await screen.findByLabelText(f.about.firstName), 'Anna');
    await user.type(screen.getByLabelText(f.about.lastName), 'Ozola');
    await user.click(screen.getByRole('button', { name: f.about.submit }));
    // Both ticks are required.
    expect(calls.some((c) => c.path === '/api/v1/auth/email-code/register')).toBe(false);
    await user.click(screen.getByLabelText(en.identity.adult));
    await user.click(screen.getByLabelText(/I accept the terms/));
    expect(screen.getByRole('link', { name: 'terms' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'privacy policy' })).toHaveAttribute('href', '/privacy');
    await user.click(screen.getByRole('button', { name: f.about.submit }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/login?step=id&next=%2Flistings%2Fnew', expect.anything()),
    );
    expect(calls.find((c) => c.path === '/api/v1/auth/email-code/register')?.body).toEqual({
      ticket: 'tkt',
      name: 'Anna Ozola',
      adult: true,
      dataConsent: true,
      locale: 'en',
    });
  });

  it('step 3 with a timed-out ticket offers to start again', async () => {
    writeFlow({
      email: 'new@mail.lv',
      sentAt: Date.now(),
      ticket: 'tkt',
      ticketExpiresAt: '2000-01-01T00:00:00Z',
    });
    renderFlow('about');
    expect(await screen.findByText(f.about.expired)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: f.about.restart }));
    expect(push).toHaveBeenCalledWith('/login?next=%2Flistings%2Fnew', expect.anything());
  });

  it('step 4 welcomes the new person and offers the ID check now or later, both keeping next', async () => {
    renderFlow('id', {}, true);
    expect(await screen.findByText(/Your account is ready, Anna/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: f.id.now })).toHaveAttribute(
      'href',
      '/verify-identity?next=%2Flistings%2Fnew',
    );
    expect(screen.getByRole('link', { name: f.id.skip })).toHaveAttribute('href', '/listings/new');
    expect(screen.getByRole('link', { name: f.close })).toHaveAttribute('href', '/listings/new');
  });
});
