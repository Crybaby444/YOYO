import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { openProfileTab } from '@/lib/profile/open-tab';
import { ProfileTabs } from './ProfileTabs';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/search',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

describe('ProfileTabs', () => {
  const noShops = { 'GET /api/v1/users/owner-1/shops': { status: 200, body: { items: [] } } } as const;
  const oneReview = {
    'GET /api/v1/users/owner-1/reviews': {
      status: 200,
      body: {
        items: [
          {
            id: 'r1',
            rating: 4,
            itemRating: 5,
            text: 'Clean and on time.',
            createdAt: '2026-12-05T10:00:00.000Z',
            author: { id: 'u2', name: '@rita' },
            authorRole: 'RENTER',
            listing: { id: 'cm1', title: 'Camping tent' },
          },
        ],
        total: 1,
        page: 1,
        pageSize: 10,
        average: 4,
        breakdown: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 0 },
      },
    },
  } as const;

  it('shows a visitor nothing empty: no shops tab without shops, no reviews tab without reviews', async () => {
    const api = fakeApi({ ...meRoute(null), ...noShops });
    window.history.replaceState(null, '', '/u/owner-1?tab=reviews');
    renderWithSession(<ProfileTabs listings={[catalogItem()]} name="Jānis" userId="owner-1" />, {
      client: api.client,
      hasSession: false,
    });
    await waitFor(() => expect(api.calls.some((call) => call.path.endsWith('/shops'))).toBe(true));
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(screen.getByRole('tab', { name: /^Items\s*1$/, selected: true })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Cordless drill' })).toBeVisible();
    window.history.replaceState(null, '', '/');
  });

  it('moves between the tabs with the arrows, Home and End; a review names the item and leads to it', async () => {
    const user = userEvent.setup();
    const api = fakeApi({ ...meRoute(null), ...noShops, ...oneReview });
    renderWithSession(
      <ProfileTabs listings={[catalogItem()]} name="Jānis" userId="owner-1" reviewCount={1} />,
      { client: api.client, hasSession: false },
    );
    const items = screen.getByRole('tab', { name: /^Items\s*1$/ });
    const reviews = screen.getByRole('tab', { name: new RegExp(`^${en.profile.reviews}\\s*1$`) });
    const chosen = (tab: HTMLElement) => {
      expect(tab).toHaveFocus();
      expect(tab).toHaveAttribute('aria-selected', 'true');
    };
    items.focus();
    await user.keyboard('{ArrowRight}');
    chosen(reviews);
    expect(await screen.findByText('Clean and on time.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Camping tent' })).toHaveAttribute(
      'href',
      expect.stringContaining('/listings/cm1'),
    );
    // The score has its own card in the header: the panel does not repeat it.
    expect(screen.getAllByRole('img', { name: '4 of 5' })).toHaveLength(1);
    await user.keyboard('{ArrowRight}');
    chosen(items);
    await user.keyboard('{End}');
    chosen(reviews);
    await user.keyboard('{Home}');
    chosen(items);
    await user.keyboard('{ArrowLeft}');
    chosen(reviews);
    window.history.replaceState(null, '', '/');
  });

  it('opens a tab from ?tab= and from a block of the page, whose panel takes the focus', async () => {
    const api = fakeApi({ ...meRoute(null), ...noShops, ...oneReview });
    const props = { listings: [catalogItem()], name: 'Jānis', userId: 'owner-1', reviewCount: 1 };
    window.history.replaceState(null, '', '/u/owner-1?tab=reviews');
    const { unmount } = renderWithSession(<ProfileTabs {...props} />, {
      client: api.client,
      hasSession: false,
    });
    expect(await screen.findByRole('tab', { name: /^Reviews/, selected: true })).toBeVisible();
    unmount();

    window.history.replaceState(null, '', '/u/owner-1');
    renderWithSession(<ProfileTabs {...props} />, { client: api.client, hasSession: false });
    expect(screen.getByRole('tab', { name: /^Items/, selected: true })).toBeVisible();
    act(() => openProfileTab('shops')); // not there: nothing happens
    expect(screen.getByRole('tab', { name: /^Items/, selected: true })).toBeVisible();
    act(() => openProfileTab('reviews'));
    expect(screen.getByRole('tab', { name: /^Reviews/, selected: true })).toBeVisible();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
    expect(window.location.search).toBe('?tab=reviews');
    window.history.replaceState(null, '', '/');
  });

  it('shows a visitor the shops tab when the person has shops, with how many', async () => {
    const api = fakeApi({
      ...meRoute(null),
      'GET /api/v1/users/owner-1/shops': {
        status: 200,
        body: {
          items: [{ id: 'shop-1', name: 'Garage', about: null, category: null, itemCount: 2, covers: [] }],
        },
      },
      'GET /api/v1/users/owner-1/reviews': {
        status: 200,
        body: { items: [], total: 0, page: 1, pageSize: 10, average: 0 },
      },
    });
    renderWithSession(<ProfileTabs listings={[catalogItem()]} name="Jānis" userId="owner-1" />, {
      client: api.client,
      hasSession: false,
    });
    expect(await screen.findByRole('tab', { name: new RegExp(`^${en.profile.shops}\\s*1$`) })).toBeVisible();
  });

  it('your own profile is the public page plus your items in any status, marked; ?tab= and ?status= open them', async () => {
    const me = testUser({ id: 'me-1' });
    const draft = {
      id: 'l1',
      status: 'DRAFT',
      title: 'Bosch drill draft',
      categoryId: null,
      dailyCents: 800,
      cover: null,
      photoCount: 0,
      rejectionReason: null,
      submittedAt: null,
      publishedAt: null,
      updatedAt: '2026-11-04T10:00:00.000Z',
      version: 1,
      activity: { requests: 0, offers: 0, nextStart: null, earnedCents: 0 },
    };
    const api = fakeApi({
      ...meRoute(me),
      'GET /api/v1/me/listings': { status: 200, body: { items: [draft] } },
      'GET /api/v1/me/shops': { status: 200, body: { items: [] } },
    });
    window.history.replaceState(null, '', '/u/me-1');
    const { unmount } = renderWithSession(<ProfileTabs listings={[]} name="Me" userId="me-1" />, {
      client: api.client,
    });
    const tile = (await screen.findByRole('heading', { name: 'Bosch drill draft' })).closest('article')!;
    expect(tile).toHaveTextContent(en.listingStatus.DRAFT);
    expect(screen.getByRole('tab', { name: new RegExp(`^${en.profile.myItems}`) })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // Only the owner has the row of statuses; choosing one is written into the address.
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: new RegExp(en.myListings.filter.DRAFT) }));
    expect(window.location.search).toBe('?status=DRAFT');
    unmount();

    window.history.replaceState(null, '', '/u/me-1?tab=items&status=DRAFT');
    renderWithSession(<ProfileTabs listings={[]} name="Me" userId="me-1" />, { client: api.client });
    expect(await screen.findByRole('radio', { name: new RegExp(en.myListings.filter.DRAFT) })).toBeChecked();
    window.history.replaceState(null, '', '/');
  });

  it('your own profile has no Favourites or Following tab: those are private and live on the Saved page', async () => {
    const me = testUser({ id: 'me-1' });
    const person = {
      id: 'p1',
      name: 'Dris Ozola',
      username: 'dris',
      city: 'Rīga',
      listingCount: 2,
      followers: 5,
      rating: null,
      reviewCount: 0,
    };
    const api = fakeApi({
      ...meRoute(me),
      'GET /api/v1/me/listings': { status: 200, body: { items: [] } },
      'GET /api/v1/me/shops': { status: 200, body: { items: [] } },
      'GET /api/v1/me/favorites': { status: 200, body: { items: [catalogItem()] } },
      'GET /api/v1/me/favorites/ids': { status: 200, body: { ids: ['cm1'] } },
      'GET /api/v1/me/following': { status: 200, body: { items: [person] } },
      'GET /api/v1/me/following/ids': { status: 200, body: { ids: ['p1'] } },
    });
    window.history.replaceState(null, '', '/u/me-1?tab=favorites');
    renderWithSession(<ProfileTabs listings={[]} name="Me" userId="me-1" />, { client: api.client });
    const items = await screen.findByRole('tab', { name: en.profile.myItems, selected: true });
    expect(items).toBeVisible();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      en.profile.myItems,
      en.profile.shops,
      en.profile.reviews,
    ]);
    // The tabs never ask for the private lists.
    await new Promise((r) => setTimeout(r, 30));
    expect(api.calls.some((call) => call.path.startsWith('/api/v1/me/favorites'))).toBe(false);
    expect(api.calls.some((call) => call.path === '/api/v1/me/following')).toBe(false);
    window.history.replaceState(null, '', '/');
  });
});
