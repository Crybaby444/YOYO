import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import deals from '../../../messages/deals/en.json';
import { apiError, fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { EmailSettings } from './EmailSettings';

const t = deals.notifications.email;

function renderEmail(routes: FakeRoutes) {
  const api = fakeApi({ ...meRoute(testUser()), ...routes });
  renderWithSession(<EmailSettings />, { client: api.client });
  return api;
}

const row = (name: string) => screen.getByRole('switch', { name: new RegExp(name) }).closest('li')!;

describe('EmailSettings', () => {
  it('shows each topic as a switch, on unless turned off, and saves a change at once with a tick on that row', async () => {
    const api = renderEmail({
      'GET /api/v1/me/email-preferences': { status: 200, body: { off: ['OFFERS'] } },
      'PUT /api/v1/me/email-preferences': (body) => ({ status: 200, body }),
    });
    const deals_ = await screen.findByRole('switch', { name: new RegExp(t.DEALS) });
    expect(deals_).toBeChecked();
    expect(screen.getByRole('switch', { name: new RegExp(t.OFFERS) })).not.toBeChecked();

    await userEvent.click(deals_);
    expect(deals_).not.toBeChecked(); // flips at once, before the answer
    await waitFor(() =>
      expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({ off: ['OFFERS', 'DEALS'] }),
    );
    expect(await within(row(t.DEALS)).findByRole('status')).toHaveTextContent(t.saved);
    // Only the row that changed says so.
    expect(within(row(t.OFFERS)).getByRole('status')).toBeEmptyDOMElement();
  });

  it('flips the switch back with an error on its row when the save fails, and Try again saves it', async () => {
    const user = userEvent.setup();
    let fail = true;
    const api = renderEmail({
      'GET /api/v1/me/email-preferences': { status: 200, body: { off: [] } },
      'PUT /api/v1/me/email-preferences': (body) =>
        fail ? apiError(500, 'INTERNAL') : { status: 200, body },
    });
    const listings = await screen.findByRole('switch', { name: new RegExp(t.LISTINGS) });

    await user.click(listings);
    const alert = await within(row(t.LISTINGS)).findByRole('alert');
    expect(alert).toHaveTextContent(t.failed);
    expect(listings).toBeChecked(); // back as it was
    expect(listings).toHaveAccessibleDescription(expect.stringContaining(t.failed));
    expect(within(row(t.DEALS)).queryByRole('alert')).toBeNull();

    fail = false;
    await user.click(within(alert).getByRole('button', { name: t.retry }));
    await waitFor(() => expect(listings).not.toBeChecked());
    expect(await within(row(t.LISTINGS)).findByRole('status')).toHaveTextContent(t.saved);
    expect(within(row(t.LISTINGS)).queryByRole('alert')).toBeNull();
    expect(api.calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([
      { off: ['LISTINGS'] },
      { off: ['LISTINGS'] },
    ]);
  });

  it('saves two quick flips one after another, the second with both changes', async () => {
    const user = userEvent.setup();
    let inFlight = 0;
    let most = 0;
    const api = renderEmail({
      'GET /api/v1/me/email-preferences': { status: 200, body: { off: [] } },
      'PUT /api/v1/me/email-preferences': async (body) => {
        most = Math.max(most, ++inFlight);
        await new Promise((resolve) => setTimeout(resolve, 30));
        inFlight -= 1;
        return { status: 200, body };
      },
    });
    await user.click(await screen.findByRole('switch', { name: new RegExp(t.DEALS) }));
    await user.click(screen.getByRole('switch', { name: new RegExp(t.OFFERS) }));
    await waitFor(() => expect(api.calls.filter((c) => c.method === 'PUT')).toHaveLength(2));
    // The second save waits for the first and carries both changes, so it cannot be overtaken.
    expect(api.calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([
      { off: ['DEALS'] },
      { off: ['DEALS', 'OFFERS'] },
    ]);
    expect(most).toBe(1);
  });

  it('gives every switch a name and a description, and says the bell and security mail always come', async () => {
    renderEmail({ 'GET /api/v1/me/email-preferences': { status: 200, body: { off: [] } } });
    const switches = await screen.findAllByRole('switch');
    expect(switches).toHaveLength(3);
    for (const s of switches) {
      expect(s).toHaveAccessibleName();
      expect(s).toHaveAccessibleDescription();
    }
    expect(screen.getByRole('heading', { name: t.alwaysTitle })).toBeInTheDocument();
    expect(screen.getByText(t.bell_hint)).toBeInTheDocument();
    expect(screen.getByText(t.account_hint)).toBeInTheDocument();
  });

  it('says when the choices did not load, with Try again instead of an error-labelled button', async () => {
    const user = userEvent.setup();
    let fail = true;
    renderEmail({
      'GET /api/v1/me/email-preferences': () =>
        fail ? apiError(500, 'INTERNAL') : { status: 200, body: { off: [] } },
    });
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(t.loadFailed);
    fail = false;
    await user.click(screen.getByRole('button', { name: t.retry }));
    expect(await screen.findAllByRole('switch')).toHaveLength(3);
  });
});
