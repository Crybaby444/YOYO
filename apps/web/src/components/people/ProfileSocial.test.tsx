import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import deals from '../../../messages/deals/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ProfileActions } from './ProfileSocial';

const push = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/u/u-2',
  useRouter: () => ({ replace: vi.fn(), push, refresh: vi.fn() }),
}));
beforeEach(() => push.mockReset());

const BACK = `/login?next=${encodeURIComponent('/u/u-2')}`;
const asGuest = () =>
  renderWithSession(<ProfileActions userId="u-2" name="@janis" />, {
    client: fakeApi(meRoute(null)).client,
    hasSession: false,
  });

describe('ProfileActions', () => {
  it('on your own profile: Edit profile and a round Share in the row others see, nothing the menus hold', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { share }));
    renderWithSession(<ProfileActions userId="me-1" name="@me" />, {
      client: fakeApi(meRoute(testUser({ id: 'me-1' }))).client,
    });
    expect(await screen.findByRole('link', { name: en.profile.edit })).toHaveAttribute(
      'href',
      '/settings/profile',
    );
    for (const name of [en.people.follow, en.profile.message, en.profile.more])
      expect(screen.queryByRole('button', { name })).toBeNull();
    for (const href of ['/bookings', '/wallet', '/messages', '/notifications'])
      expect(document.querySelector(`a[href="${href}"]`)).toBeNull();
    const shareButton = screen.getByRole('button', { name: en.profile.share });
    // The same row as someone else's: one main button, then the round one where "⋯" stands.
    const row = document.querySelector('[data-profile-actions="own"]');
    expect(row?.lastElementChild).toBe(shareButton);
    expect(shareButton).toHaveClass('size-11', 'rounded-full');
    expect(screen.getAllByRole('link').concat(screen.getAllByRole('button'))).toHaveLength(2);
    await userEvent.click(shareButton);
    expect(share).toHaveBeenCalledWith({ title: '@me', url: expect.any(String) });
    vi.unstubAllGlobals();
  });

  it('never offers Follow before it is known whose profile this is', () => {
    renderWithSession(<ProfileActions userId="me-1" name="@me" />, {
      client: fakeApi(meRoute(testUser({ id: 'me-1' }))).client,
    });
    expect(screen.queryByText(en.people.follow)).toBeNull();
  });

  it('sends a guest who follows or writes to sign in and back here', async () => {
    asGuest();
    expect(await screen.findByRole('link', { name: en.people.follow })).toHaveAttribute('href', BACK);
    expect(screen.getByRole('link', { name: en.profile.message })).toHaveAttribute('href', BACK);
  });

  it('keeps the row for someone signed in as it is for a guest: two equal buttons, nothing around them', async () => {
    renderWithSession(<ProfileActions userId="u-2" name="@janis" />, {
      client: fakeApi({
        ...meRoute(testUser({ id: 'me-1' })),
        'GET /api/v1/me/following/ids': { status: 200, body: { ids: ['u-2'] } },
      }).client,
    });
    const following = await screen.findByRole('button', {
      name: en.people.followingName.replace('{name}', '@janis'),
    });
    const message = screen.getByRole('button', { name: en.profile.message });
    expect(message.parentElement).toBe(following.parentElement);
    expect(message).toHaveClass('min-h-11', 'flex-1', '@lg:px-6');
    expect(message.className).toBe(following.className);
  });

  it('keeps Report inside the "⋯" menu, and a guest signs in first', async () => {
    asGuest();
    const more = await screen.findByRole('button', { name: en.profile.more });
    expect(screen.queryByText(deals.report.user)).toBeNull();
    await userEvent.click(more);
    const menu = screen.getByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual([en.profile.share, deals.report.user]);
    await userEvent.click(within(menu).getByRole('menuitem', { name: deals.report.user }));
    expect(push).toHaveBeenCalledWith(BACK);
  });

  it('opens the report dialog from the menu for someone signed in, and gives the focus back', async () => {
    renderWithSession(<ProfileActions userId="u-2" name="@janis" />, {
      client: fakeApi({
        ...meRoute(testUser({ id: 'me-1' })),
        'GET /api/v1/me/following/ids': { status: 200, body: { ids: [] } },
      }).client,
    });
    const more = await screen.findByRole('button', { name: en.profile.more });
    await userEvent.click(more);
    await userEvent.click(screen.getByRole('menuitem', { name: deals.report.user }));
    const dialog = await screen.findByRole('dialog', { name: deals.report.title });
    await userEvent.click(within(dialog).getByRole('button', { name: deals.report.cancel }));
    await waitFor(() => expect(more).toHaveFocus());
  });
});
