import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OwnerListingSummary } from '@yoyo/shared';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { MyListings } from './MyListings';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/dashboard/lending',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const m = en.myListings;

function summary(overrides: Partial<OwnerListingSummary> = {}): OwnerListingSummary {
  return {
    id: 'l1',
    status: 'DRAFT',
    title: 'Bosch drill',
    categoryId: null,
    dailyCents: 800,
    cover: { thumb: '/t', card: '/c', full: '/f' },
    photoCount: 1,
    rejectionReason: null,
    submittedAt: null,
    publishedAt: null,
    updatedAt: '2026-11-04T10:00:00.000Z',
    version: 2,
    activity: { requests: 0, offers: 0, nextStart: null, earnedCents: 0 },
    ...overrides,
  };
}

function renderMine(routes: FakeRoutes, initial: 'ALL' | 'ARCHIVED' = 'ALL') {
  const { client, calls } = fakeApi({ ...meRoute(testUser()), ...routes });
  renderWithSession(<MyListings initialStatus={initial} />, { client });
  return calls;
}

describe('MyListings', () => {
  it('says what is going on with a published item: requests waiting (a way to them), the next rental, what it earned', async () => {
    renderMine({
      'GET /api/v1/me/listings': {
        status: 200,
        body: {
          items: [
            summary({
              status: 'PUBLISHED',
              publishedAt: '2026-11-04T10:00:00.000Z',
              activity: { requests: 2, offers: 1, nextStart: '2026-11-20', earnedCents: 12_500 },
            }),
          ],
        },
      },
    });
    const waiting = await screen.findByRole('link', { name: '2 requests waiting' });
    expect(waiting).toHaveAttribute('href', '/bookings?role=owner');
    expect(screen.getByRole('link', { name: '1 price offer' })).toHaveAttribute(
      'href',
      '/bookings?role=owner',
    );
    expect(screen.getByText('Next rental from 20 Nov')).toBeInTheDocument();
    expect(screen.getByText('Earned €125')).toBeInTheDocument();
  });

  it('invites a new owner to lend the first item', async () => {
    renderMine({ 'GET /api/v1/me/listings': { status: 200, body: { items: [] } } });
    expect(await screen.findByRole('heading', { name: m.emptyTitle })).toBeVisible();
    expect(screen.getAllByRole('link', { name: m.lend }).at(-1)).toHaveAttribute('href', '/listings/new');
  });

  it('shows every item as a square tile: a not-live one marked on its photo, a live one as the public sees it', async () => {
    renderMine({
      'GET /api/v1/me/listings': {
        status: 200,
        body: {
          items: [
            summary({
              id: 'l3',
              title: 'Kayak',
              status: 'PUBLISHED',
              publishedAt: '2026-11-04T10:00:00.000Z',
            }),
            summary(),
            summary({
              id: 'l2',
              title: 'Tent',
              status: 'REJECTED',
              rejectionReason: 'The photo shows a different tent.',
            }),
          ],
        },
      },
    });
    const tent = (await screen.findByRole('heading', { name: 'Tent' })).closest('article')!;
    expect(within(tent).getByText(en.listingStatus.REJECTED)).toBeVisible();
    expect(within(tent).getByText('The photo shows a different tent.')).toBeVisible();
    expect(within(tent).getByRole('link', { name: m.fix })).toHaveAttribute(
      'href',
      '/listings/l2/edit?step=basics',
    );
    const drill = screen.getByRole('heading', { name: 'Bosch drill' }).closest('article')!;
    expect(within(drill).getByText(en.listingStatus.DRAFT)).toBeVisible();
    expect(within(drill).getByText('€8 a day')).toBeVisible();
    expect(within(drill).getByRole('link', { name: 'Bosch drill' })).toHaveAttribute(
      'href',
      '/listings/l1/edit',
    );
    // A live item: no badge, and its tile leads to its page.
    const kayak = screen.getByRole('heading', { name: 'Kayak' }).closest('article')!;
    expect(within(kayak).queryByText(en.listingStatus.PUBLISHED)).toBeNull();
    expect(within(kayak).getByRole('link', { name: 'Kayak' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/listings\/l3-/),
    );
    // What needs you first: rejected, then drafts, then live. A new one starts at the head of the grid.
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(['Tent', 'Bosch drill', 'Kayak']);
    expect(screen.getByRole('link', { name: m.lend })).toHaveAttribute('href', '/listings/new');
  });

  it('narrows the grid by status: only the statuses you have, with how many, and Deleted asked for when chosen', async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    const { client, calls } = fakeApi({
      ...meRoute(testUser()),
      'GET /api/v1/me/listings': {
        status: 200,
        body: {
          items: [
            summary(),
            summary({ id: 'l2', title: 'Tent', status: 'HIDDEN', publishedAt: '2026-11-01T10:00:00.000Z' }),
          ],
        },
      },
    });
    renderWithSession(<MyListings initialStatus="ALL" onStatusChange={changed} />, { client });
    const group = await screen.findByRole('group', { name: m.filterLabel });
    const options = within(group).getAllByRole('radio');
    expect(options.map((o) => o.closest('label')!.textContent)).toEqual([
      `${m.filter.ALL}2`,
      `${m.filter.DRAFT}1`,
      `${m.filter.HIDDEN}1`,
      m.filter.ARCHIVED,
    ]);
    expect(within(group).queryByRole('radio', { name: new RegExp(m.filter.PUBLISHED) })).toBeNull();

    await user.click(within(group).getByRole('radio', { name: new RegExp(m.filter.HIDDEN) }));
    expect(changed).toHaveBeenLastCalledWith('HIDDEN');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Tent']);
    expect(screen.queryByRole('link', { name: m.lend })).toBeNull();

    expect(calls.some((c) => c.query === 'status=ARCHIVED')).toBe(false);
    await user.click(within(group).getByRole('radio', { name: m.filter.ARCHIVED }));
    await waitFor(() => expect(calls.some((c) => c.query === 'status=ARCHIVED')).toBe(true));
    expect(changed).toHaveBeenLastCalledWith('ARCHIVED');
  });

  it('asks the API for deleted listings only when they are opened, also with no items at all', async () => {
    const user = userEvent.setup();
    const calls = renderMine({ 'GET /api/v1/me/listings': { status: 200, body: { items: [] } } });
    await user.click(await screen.findByRole('button', { name: m.deleted.show }));
    await waitFor(() => expect(calls.some((c) => c.query === 'status=ARCHIVED')).toBe(true));
    expect(await screen.findByText(m.deleted.none)).toBeVisible();
  });

  it('opens on a status from the address, and on everything when there is nothing in it', async () => {
    const { client } = fakeApi({
      ...meRoute(testUser()),
      'GET /api/v1/me/listings': {
        status: 200,
        body: { items: [summary(), summary({ id: 'l2', title: 'Tent', status: 'PUBLISHED' })] },
      },
    });
    const { unmount } = renderWithSession(<MyListings initialStatus="PUBLISHED" />, { client });
    expect(await screen.findByRole('radio', { name: new RegExp(m.filter.PUBLISHED) })).toBeChecked();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Tent']);
    unmount();
    renderWithSession(<MyListings initialStatus="HIDDEN" />, { client });
    expect(await screen.findByRole('radio', { name: new RegExp(`^${m.filter.ALL}`) })).toBeChecked();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
  });

  it('has no "in review" filter or badge: a listing left from the old review queue shows under All as not live yet', async () => {
    renderMine({
      'GET /api/v1/me/listings': {
        status: 200,
        body: {
          items: [
            summary({ status: 'PUBLISHED', publishedAt: '2026-11-03T10:00:00.000Z' }),
            summary({ id: 'l2', title: 'Tent', status: 'PENDING_REVIEW' }),
          ],
        },
      },
    });
    expect(await screen.findByRole('heading', { level: 2, name: 'Tent' })).toBeVisible();
    const radios = screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label') ?? r.textContent);
    expect(radios.join(' ')).not.toMatch(/review/i);
    expect(screen.queryByText(/in review/i)).toBeNull();
    expect(screen.getByText(en.listingStatus.PENDING_REVIEW)).toBeVisible();
  });

  it('hides a published listing from its "more" menu, where edit and copy link come first', async () => {
    const user = userEvent.setup();
    const live = summary({ status: 'PUBLISHED', publishedAt: '2026-11-03T10:00:00.000Z' });
    const calls = renderMine({
      'GET /api/v1/me/listings': { status: 200, body: { items: [live] } },
      'POST /api/v1/listings/l1/hide': { status: 200, body: { listing: {} } },
    });
    expect(screen.queryByRole('button', { name: en.listingActions.hide })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'More actions for Bosch drill' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      m.edit,
      m.copyLink,
      en.listingActions.hide,
      en.listingActions.delete,
    ]);
    await user.click(screen.getByRole('menuitem', { name: en.listingActions.hide }));
    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/listings/l1/hide')).toBe(true));
    expect(await screen.findByText(en.listingActions.hidden)).toBeVisible();
  });

  it('opens with as many squares as the public grid (the lend square counts), then "Show more"', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 30 }, (_, i) =>
      summary({
        id: `l${i}`,
        title: `Item ${i}`,
        status: 'PUBLISHED',
        publishedAt: '2026-11-04T10:00:00.000Z',
      }),
    );
    renderMine({ 'GET /api/v1/me/listings': { status: 200, body: { items: many } } });
    await screen.findByRole('heading', { name: 'Item 0' });
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(23);
    expect(screen.getByText('23 of 30')).toBeVisible();
    await user.click(screen.getByRole('button', { name: en.profile.showMore }));
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(30);
    expect(screen.getByRole('link', { name: 'Item 23' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: en.profile.showMore })).toBeNull();
  });
});
