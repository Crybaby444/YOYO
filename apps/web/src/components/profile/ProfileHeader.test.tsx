import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PublicProfile } from '@yoyo/shared';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { apiError, fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ProfileHeader } from './ProfileHeader';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/u/u-2',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

type User = PublicProfile['user'];
const person = (over: Partial<User> = {}): User => ({
  id: 'u-2',
  name: '@ilzemxitzq1d',
  firstName: 'Ilze',
  username: 'ilzemxitzq1d',
  city: 'Rīga',
  memberSince: '2026-11-10T10:00:00.000Z',
  emailVerified: true,
  phoneVerified: false,
  identityVerified: false,
  completedDeals: 0,
  listingCount: 0,
  rating: null,
  reviewCount: 0,
  responseMinutes: null,
  about: null,
  followers: 0,
  following: 7,
  ...over,
});
const asGuest = (user: User, locale: 'en' | 'lv' | 'ru' = 'en', routes = {}) =>
  renderWithSession(<ProfileHeader user={user} />, {
    client: fakeApi({ ...meRoute(null), ...routes }).client,
    hasSession: false,
    locale,
  });
const stats = () =>
  within(document.querySelector('[data-profile-stats]') as HTMLElement)
    .getAllByRole('listitem')
    .map((li) => li.textContent);

describe('ProfileHeader', () => {
  it('always shows items, followers and deals, zeros too', () => {
    asGuest(person());
    expect(stats()).toEqual(['0 items', '0 followers', '0 deals']);
  });

  it('counts in the words of each language', () => {
    asGuest(person({ listingCount: 1, followers: 3, completedDeals: 5 }), 'ru');
    expect(stats()).toEqual(['1 вещь', '3 подписчика', '5 сделок']);
  });

  it('never shows whom the person follows', async () => {
    asGuest(person({ following: 7 }));
    await screen.findByRole('link', { name: en.people.follow });
    expect(document.body.textContent).not.toMatch(/following|7/i);
  });

  it('opens who follows them from the followers number', async () => {
    asGuest(person({ followers: 1 }), 'en', {
      'GET /api/v1/users/u-2/followers': {
        status: 200,
        body: {
          items: [{ id: 'u-9', name: '@olga', username: 'olga', city: null, listingCount: 2, followers: 0 }],
        },
      },
    });
    await userEvent.click(screen.getByRole('button', { name: '1 follower' }));
    const dialog = await screen.findByRole('dialog', { name: 'Who follows @ilzemxitzq1d' });
    expect(await within(dialog).findByRole('link', { name: '@olga' })).toHaveAttribute('href', '/u/u-9');
  });

  it('says so when the list of followers does not load, and tries again', async () => {
    asGuest(person({ followers: 1 }), 'en', { 'GET /api/v1/users/u-2/followers': apiError(500, 'INTERNAL') });
    await userEvent.click(screen.getByRole('button', { name: '1 follower' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.profile.followersFailed);
    expect(screen.getByRole('button', { name: en.profile.retry })).toBeInTheDocument();
  });

  it('takes the follower back when the API refuses the follow', async () => {
    renderWithSession(<ProfileHeader user={person({ followers: 3 })} />, {
      client: fakeApi({
        ...meRoute(testUser({ id: 'me-1' })),
        'GET /api/v1/me/following/ids': { status: 200, body: { ids: [] } },
        'POST /api/v1/users/u-2/follow': apiError(500, 'INTERNAL'),
      }).client,
    });
    const follow = await screen.findByRole('button', { name: 'Follow @ilzemxitzq1d' });
    await waitFor(() => expect(follow).toBeEnabled());
    await userEvent.click(follow);
    await waitFor(() => expect(follow).toHaveAttribute('aria-pressed', 'false'));
    expect(stats()[1]).toBe('3 followers');
  });

  it('counts your own follow at once', async () => {
    let ids: string[] = [];
    renderWithSession(<ProfileHeader user={person({ followers: 3 })} />, {
      client: fakeApi({
        ...meRoute(testUser({ id: 'me-1' })),
        'GET /api/v1/me/following/ids': () => ({ status: 200, body: { ids } }),
        'POST /api/v1/users/u-2/follow': () => {
          ids = ['u-2'];
          return { status: 204 };
        },
      }).client,
    });
    const follow = await screen.findByRole('button', { name: 'Follow @ilzemxitzq1d' });
    await waitFor(() => expect(follow).toBeEnabled());
    await userEvent.click(follow);
    await waitFor(() => expect(stats()[1]).toBe('4 followers'));
  });

  it('keeps the number right after leaving and coming Back to the same, older page', async () => {
    let follows = false;
    const answer = () => ({
      status: 200,
      body: { user: person({ followers: follows ? 1 : 0 }), listings: [] },
    });
    function Visit() {
      const [here, setHere] = useState(true);
      return (
        <>
          <button onClick={() => setHere(!here)}>go</button>
          {/* Back shows the page as it was first made: 0 followers. */}
          {here && <ProfileHeader user={person({ followers: 0 })} />}
        </>
      );
    }
    renderWithSession(<Visit />, {
      client: fakeApi({
        ...meRoute(testUser({ id: 'me-1' })),
        'GET /api/v1/me/following/ids': () => ({ status: 200, body: { ids: follows ? ['u-2'] : [] } }),
        'GET /api/v1/users/u-2': answer,
        'POST /api/v1/users/u-2/follow': () => {
          follows = true;
          return { status: 204 };
        },
        'DELETE /api/v1/users/u-2/follow': () => {
          follows = false;
          return { status: 204 };
        },
      }).client,
    });
    const leaveAndComeBack = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'go' }));
      expect(document.querySelector('[data-profile-stats]')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'go' }));
    };
    const follow = await screen.findByRole('button', { name: 'Follow @ilzemxitzq1d' });
    await waitFor(() => expect(follow).toBeEnabled());
    await userEvent.click(follow);
    await waitFor(() => expect(stats()[1]).toBe('1 follower'));
    await leaveAndComeBack();
    await waitFor(() => expect(stats()[1]).toBe('1 follower'));
    await userEvent.click(await screen.findByRole('button', { name: 'Following @ilzemxitzq1d' }));
    await waitFor(() => expect(stats()[1]).toBe('0 followers'));
    await leaveAndComeBack();
    expect(stats()[1]).toBe('0 followers');
  });

  it('keeps the last word of a name and the tick together, and parts a name only between words', () => {
    asGuest(person({ firstName: 'Maksimiliāna-Konstantīna', identityVerified: true }));
    const name = screen.getByRole('heading', { level: 1, name: 'Maksimiliāna-Konstantīna' });
    expect(name.querySelector('.whitespace-normal')).toHaveTextContent(/^Maksimiliāna-$/);
    expect(name.parentElement).toHaveClass('whitespace-nowrap');
    expect(name.nextElementSibling).toHaveAttribute('data-verified');
  });

  it('keeps a handle that stands alone as it is written: no capitals, and a long one may break', () => {
    asGuest(person({ firstName: null }));
    const name = screen.getByRole('heading', { level: 1, name: '@ilzemxitzq1d' });
    expect(name.closest('.uppercase, .font-display')).toBeNull();
    expect(name).toHaveClass('[overflow-wrap:anywhere]');
  });

  it('puts the first name over the small handle, which is never in capitals', () => {
    asGuest(person());
    expect(screen.getByRole('heading', { level: 1, name: 'Ilze' })).toBeInTheDocument();
    expect(screen.getByText('@ilzemxitzq1d')).not.toHaveClass('uppercase');
  });

  it('marks a confirmed identity with one tick, and nothing otherwise', () => {
    const { unmount } = asGuest(person({ identityVerified: true }));
    expect(screen.getAllByRole('img', { name: en.profile.hero.verified })).toHaveLength(1);
    unmount();
    asGuest(person());
    expect(screen.queryByRole('img', { name: en.profile.hero.verified })).toBeNull();
  });

  it('draws your own header as others see it, without words: no request for them, only Edit profile added', async () => {
    renderWithSession(<ProfileHeader user={person({ id: 'me-1', about: null })} />, {
      client: fakeApi(meRoute(testUser({ id: 'me-1' }))).client,
    });
    const edit = await screen.findByRole('link', { name: en.profile.edit });
    const header = screen.getByRole('banner');
    // The only link to the settings is Edit profile itself.
    expect([...header.querySelectorAll('a[href="/settings/profile"]')]).toEqual([edit]);
    expect(screen.queryByText(/a few words/i)).toBeNull();
  });

  it('shows the words when there are some, to you and to a guest alike', async () => {
    asGuest(person({ about: 'Lending my tools since 2020.' }));
    expect(await screen.findByText('Lending my tools since 2020.')).toBeInTheDocument();
  });
});
