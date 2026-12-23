import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { FirstSteps } from './FirstSteps';

const routes = {
  'GET /api/v1/me/listings': { status: 200, body: { items: [] } },
  'GET /api/v1/me/badges': {
    status: 200,
    body: {
      messages: 0,
      notifications: 0,
      deals: { renter: { open: 0, needsAction: 0 }, owner: { open: 0, needsAction: 0 } },
    },
  },
};

const fresh = (overrides: Parameters<typeof testUser>[0] = {}) =>
  testUser({
    id: 'me-1',
    emailVerified: true,
    identityVerified: false,
    about: null,
    city: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  });

const progress = (done: number) =>
  en.firstSteps.progress.replace('{done}', String(done)).replace('{total}', '5');

describe('FirstSteps', () => {
  it('is one slim row on the profile: how far, and the next step; the whole list opens in a dialog', async () => {
    const user = userEvent.setup();
    const api = fakeApi({ ...meRoute(fresh()), ...routes });
    const { container } = renderWithSession(<FirstSteps forUserId="me-1" />, { client: api.client });
    const strip = await screen.findByRole('button', { name: new RegExp(en.firstSteps.title) });
    expect(strip).toHaveAttribute('aria-haspopup', 'dialog');
    expect(strip).toHaveTextContent(progress(2));
    expect(strip).toHaveTextContent(en.firstSteps.next.replace('{step}', en.firstSteps.steps.identity.title));
    // No list and no heading on the page itself: the strip does not take the profile over.
    expect(screen.queryByRole('heading')).toBeNull();
    expect(container.querySelector('ol')).toBeNull();

    await user.click(strip);
    const dialog = screen.getByRole('dialog', { name: en.firstSteps.title });
    expect(dialog).toBeVisible();
    const segments = dialog.querySelectorAll('[data-progress] > span');
    expect(segments).toHaveLength(5);
    expect([...segments].filter((segment) => segment.hasAttribute('data-done'))).toHaveLength(2);
    expect(
      screen.getByRole('link', { name: new RegExp(en.firstSteps.steps.identity.title) }),
    ).toHaveAttribute('href', '/verify-identity');
    expect(screen.getByRole('link', { name: new RegExp(en.firstSteps.steps.about.title) })).toHaveAttribute(
      'href',
      '/settings/profile',
    );
    expect(screen.getByText('No service fee in your first 30 days.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: en.dialog.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(strip).toHaveFocus();
  });

  it('asks for the email first, with "send again" on its step', async () => {
    const user = userEvent.setup();
    const api = fakeApi({ ...meRoute(fresh({ emailVerified: false })), ...routes });
    renderWithSession(<FirstSteps forUserId="me-1" />, { client: api.client });
    const strip = await screen.findByRole('button', { name: new RegExp(en.firstSteps.title) });
    expect(strip).toHaveTextContent(en.firstSteps.next.replace('{step}', en.firstSteps.steps.email.title));
    await user.click(strip);
    const resend = screen.getByRole('button', { name: en.banner.verifyEmail.resend });
    expect(resend).toBeVisible();
    // The button stands under the step's words, in their column, so it can never squeeze the title.
    const words = screen.getByText(en.firstSteps.steps.email.title).parentElement!;
    expect(words).toContainElement(resend);
    expect(resend.closest('[data-step-action]')).not.toBeNull();
  });

  it('is not on someone else’s profile, and not there once every step is done', async () => {
    const api = fakeApi({ ...meRoute(fresh()), ...routes });
    const { container, unmount } = renderWithSession(<FirstSteps forUserId="someone-else" />, {
      client: api.client,
    });
    await waitFor(() => expect(api.calls.some((call) => call.path === '/api/v1/me')).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector('[data-first-steps]')).toBeNull();
    unmount();

    const done = fakeApi({
      ...meRoute(fresh({ identityVerified: true, about: 'I fix bikes.', city: 'Rīga' })),
      ...routes,
      'GET /api/v1/me/listings': {
        status: 200,
        body: { items: [{ id: 'l1', status: 'DRAFT' }] },
      },
    });
    const second = renderWithSession(<FirstSteps forUserId="me-1" />, { client: done.client });
    await waitFor(() => expect(done.calls.some((call) => call.path === '/api/v1/me/listings')).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(second.container.querySelector('[data-first-steps]')).toBeNull();
  });

  it('after the first month stays only while the email is unconfirmed (the old reminder), without the welcome line', async () => {
    const user = userEvent.setup();
    const old = new Date(Date.now() - 40 * 24 * 3600 * 1000).toISOString();
    const confirmed = fakeApi({ ...meRoute(fresh({ createdAt: old })), ...routes });
    const first = renderWithSession(<FirstSteps forUserId="me-1" />, { client: confirmed.client });
    await new Promise((r) => setTimeout(r, 50));
    expect(first.container.querySelector('[data-first-steps]')).toBeNull();
    first.unmount();

    const api = fakeApi({ ...meRoute(fresh({ createdAt: old, emailVerified: false })), ...routes });
    renderWithSession(<FirstSteps forUserId="me-1" />, { client: api.client });
    const strip = await screen.findByRole('button', { name: new RegExp(en.firstSteps.title) });
    expect(strip).toHaveTextContent(en.firstSteps.next.replace('{step}', en.firstSteps.steps.email.title));
    await user.click(strip);
    expect(screen.getByRole('button', { name: en.banner.verifyEmail.resend })).toBeVisible();
    expect(screen.queryByText(/No service fee in your first/)).toBeNull();
  });
});
