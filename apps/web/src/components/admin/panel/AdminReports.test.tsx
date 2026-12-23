import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AdminReport } from '@yoyo/shared';
import { describe, expect, it, vi } from 'vitest';
import admin from '../../../../messages/admin/en.json';
import { fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { AdminReports } from './AdminReports';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/admin/reports',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const t = admin.admin.reports;

function report(over: Partial<AdminReport> = {}): AdminReport {
  return {
    id: 'r1',
    target: 'LISTING',
    reason: 'SCAM',
    note: 'Asks to pay outside Yoyo',
    status: 'OPEN',
    createdAt: '2026-12-18T09:00:00.000Z',
    reporter: { id: 'u3', name: 'Rita' },
    subject: { id: 'listing-1', label: 'Cheap phone', userId: 'u2' },
    resolution: null,
    resolvedAt: null,
    ...over,
  };
}

function renderReports(items: AdminReport[], routes: FakeRoutes = {}) {
  const { client, calls } = fakeApi({
    ...meRoute(testUser({ role: 'ADMIN' })),
    'GET /api/v1/admin/reports': { status: 200, body: { items, total: items.length } },
    ...routes,
  });
  renderWithSession(<AdminReports status="OPEN" page={1} />, { client });
  return calls;
}

describe('AdminReports: moderation is reports only (owner, 2026-12-18)', () => {
  it('says listings go live without review and moderators check what people report', async () => {
    renderReports([]);
    expect(await screen.findByText(t.intro)).toBeVisible();
    expect(t.intro).toMatch(/without review/);
  });

  it('takes a reported listing down with the words written as the reason the owner gets', async () => {
    const user = userEvent.setup();
    const calls = renderReports([report()], {
      'POST /api/v1/admin/listings/listing-1/takedown': { status: 200, body: undefined },
    });
    const card = (await screen.findByRole('link', { name: 'Cheap phone' })).closest('article')!;
    const takeDown = within(card).getByRole('button', { name: t.takeDown });
    expect(takeDown).toBeDisabled();
    await user.type(within(card).getByLabelText(t.resolution), 'The photos are of another phone.');
    await user.click(takeDown);
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/takedown'))?.body).toEqual({
        reason: 'The photos are of another phone.',
      }),
    );
    // The API resolves the report itself; the card does not close it a second time.
    expect(calls.some((c) => c.path.endsWith('/close'))).toBe(false);
    expect(await screen.findByText(t.takenDown)).toBeVisible();
  });

  it('dismisses a report, leaving the listing as it is', async () => {
    const user = userEvent.setup();
    const calls = renderReports([report()], {
      'POST /api/v1/admin/reports/r1/close': {
        status: 200,
        body: {
          report: report({ status: 'DISMISSED', resolution: 'Fine', resolvedAt: '2026-12-18T10:00:00.000Z' }),
        },
      },
    });
    const card = (await screen.findByRole('link', { name: 'Cheap phone' })).closest('article')!;
    await user.type(within(card).getByLabelText(t.resolution), 'Fine');
    await user.click(within(card).getByRole('button', { name: t.dismiss }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/close'))?.body).toEqual({
        status: 'DISMISSED',
        resolution: 'Fine',
      }),
    );
    expect(calls.some((c) => c.path.endsWith('/takedown'))).toBe(false);
  });

  it('offers no take-down for a report about a person or a message', async () => {
    renderReports([report({ id: 'r2', target: 'USER', subject: { id: 'u2', label: 'Olga', userId: 'u2' } })]);
    const card = (await screen.findByRole('link', { name: 'Olga' })).closest('article')!;
    expect(within(card).queryByRole('button', { name: t.takeDown })).toBeNull();
    expect(within(card).getByRole('button', { name: t.dismiss })).toBeVisible();
  });
});
