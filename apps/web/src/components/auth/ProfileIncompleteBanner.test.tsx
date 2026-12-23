import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ProfileIncompleteBanner } from './ProfileIncompleteBanner';

const pathname = vi.hoisted(() => ({ value: '/' }));
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => pathname.value,
}));

function show(user: ReturnType<typeof testUser>, at = '/') {
  pathname.value = at;
  renderWithSession(<ProfileIncompleteBanner />, { client: fakeApi(meRoute(user)).client });
}

describe('ProfileIncompleteBanner', () => {
  it('sends a missing tick to Settings → Account, where the ticks are given', async () => {
    show(testUser({ dataConsent: false }));
    expect(await screen.findByRole('link', { name: en.identity.completeLink })).toHaveAttribute(
      'href',
      '/settings/account#consents',
    );
  });

  it('sends a missing username to Settings → Profile', async () => {
    show(testUser({ username: null }));
    expect(await screen.findByRole('link', { name: en.identity.completeLink })).toHaveAttribute(
      'href',
      '/settings/profile',
    );
  });

  it.each([
    ['on the settings themselves', testUser({ adultConfirmed: false }), '/settings/account'],
    ['for a complete account', testUser(), '/'],
  ])('stays away %s', async (_, user, at) => {
    show(user, at);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('link', { name: en.identity.completeLink })).toBeNull();
  });
});
