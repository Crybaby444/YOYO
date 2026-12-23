import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { stubMatchMedia } from '@/test/match-media';
import { renderWithSession } from '@/test/render';
import { SettingsIndex } from './SettingsIndex';

const replace = vi.fn();
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/settings',
}));

/** matchMedia answering "a laptop" (min-width: 64rem) as asked. */
function stubWidth(laptop: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('min-width: 64rem') ? laptop : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}

describe('SettingsIndex (/settings)', () => {
  beforeEach(() => {
    replace.mockClear();
    window.location.hash = '';
  });
  afterEach(() => stubMatchMedia(false));

  it('on a phone: the heading, the summary and the four sections, no redirect', async () => {
    stubWidth(false);
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SettingsIndex />, { client });

    expect(screen.getByRole('heading', { level: 1, name: en.settings.title })).toBeInTheDocument();
    expect(await screen.findByTestId('settings-summary')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(4);
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows rows of skeleton while the session loads', () => {
    stubWidth(false);
    const { client } = fakeApi({ 'GET /api/v1/me': () => new Promise(() => {}) });
    const { container } = renderWithSession(<SettingsIndex />, { client });
    expect(screen.getAllByTestId('session-skeleton')[0]).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelectorAll('[data-skeleton-row]').length).toBeGreaterThan(0);
  });

  it('on a laptop: opens Profile once signed in', async () => {
    stubWidth(true);
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SettingsIndex />, { client });
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/settings/profile'));
  });

  it('on a laptop: an administrator opens Security', async () => {
    stubWidth(true);
    const { client } = fakeApi(meRoute(testUser({ role: 'ADMIN' })));
    renderWithSession(<SettingsIndex />, { client });
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/settings/security'));
  });

  it('a visitor is sent to sign in, never to a section', async () => {
    stubWidth(true);
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SettingsIndex />, { client, hasSession: false });
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?next=%2Fsettings'));
    expect(replace).not.toHaveBeenCalledWith('/settings/profile');
  });

  it('the old deep link #identity goes to Account at any width', async () => {
    stubWidth(false);
    window.location.hash = '#identity';
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SettingsIndex />, { client });
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/settings/account#identity'));
  });
});
