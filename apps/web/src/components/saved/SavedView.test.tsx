import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { SavedView } from './SavedView';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/saved',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const s = en.saved;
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

function routes(favorites: unknown[], following: unknown[]): FakeRoutes {
  return {
    ...meRoute(testUser({ id: 'me-1' })),
    'GET /api/v1/me/favorites': { status: 200, body: { items: favorites } },
    'GET /api/v1/me/favorites/ids': { status: 200, body: { ids: [] } },
    'GET /api/v1/me/following': { status: 200, body: { items: following } },
    'GET /api/v1/me/following/ids': { status: 200, body: { ids: following.map(() => 'p1') } },
    'GET /api/v1/me/following/feed': { status: 200, body: { items: [], total: 0 } },
  };
}

describe('SavedView', () => {
  it('holds what you keep for yourself: Items (favourites) and People (who you follow), with how many', async () => {
    const user = userEvent.setup();
    const api = fakeApi(routes([catalogItem()], [person]));
    window.history.replaceState(null, '', '/saved');
    renderWithSession(<SavedView />, { client: api.client });
    expect(await screen.findByRole('tab', { name: `${s.items}1`, selected: true })).toBeVisible();
    expect(await screen.findByRole('tab', { name: `${s.people}1` })).toBeVisible();
    expect(screen.getByRole('link', { name: /Cordless drill/ })).toBeVisible();

    await user.click(screen.getByRole('tab', { name: new RegExp(`^${s.people}`) }));
    expect(window.location.search).toBe('?tab=people');
    expect(await screen.findByText('Dris Ozola')).toBeVisible();
    window.history.replaceState(null, '', '/');
  });

  it('opens a part from ?tab= (the old profile tabs lead here) and says when nothing is saved', async () => {
    const api = fakeApi(routes([], []));
    window.history.replaceState(null, '', '/saved?tab=people');
    const { unmount } = renderWithSession(<SavedView />, { client: api.client });
    expect(await screen.findByRole('tab', { name: s.people, selected: true })).toBeVisible();
    expect(await screen.findByRole('heading', { name: en.people.nobody })).toBeVisible();
    unmount();

    window.history.replaceState(null, '', '/saved?tab=items');
    renderWithSession(<SavedView />, { client: api.client });
    expect(await screen.findByRole('heading', { name: s.noItemsTitle })).toBeVisible();
    expect(screen.getByRole('link', { name: s.browse })).toHaveAttribute('href', '/c');
    window.history.replaceState(null, '', '/');
  });

  it('says when the saved items did not load, with a way to try again', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      ...routes([], []),
      'GET /api/v1/me/favorites': { status: 500, body: { message: 'boom' } },
    });
    renderWithSession(<SavedView />, { client: api.client });
    expect(await screen.findByText(s.loadFailed, {}, { timeout: 4000 })).toBeVisible();
    const before = api.calls.filter((c) => c.path === '/api/v1/me/favorites').length;
    await user.click(screen.getByRole('button', { name: s.retry }));
    await waitFor(() =>
      expect(api.calls.filter((c) => c.path === '/api/v1/me/favorites').length).toBeGreaterThan(before),
    );
  });
});
