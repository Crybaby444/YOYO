import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { SettingsScreen } from './SettingsScreen';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/settings/profile',
}));

// Settings → Profile guards unsaved changes with the app router (useLeaveGuard).
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const nav = en.settings.nav;

describe('SettingsScreen', () => {
  it('Profile: one heading, the section name, and a way back to the list', async () => {
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SettingsScreen section="profile" />, { client });

    expect(await screen.findByLabelText(en.auth.fields.fullName, { exact: true })).toBeInTheDocument();
    const headings = screen.getAllByRole('heading');
    expect(headings.filter((h) => h.tagName === 'H1').map((h) => h.textContent)).toEqual([nav.profile.label]);
    // No "SETTINGS" + "PROFILE" twice over: the form has no heading of its own.
    expect(screen.queryByRole('heading', { level: 2, name: en.settings.profile.title })).toBeNull();
    expect(screen.queryByRole('heading', { name: en.settings.title })).toBeNull();
    expect(screen.getByRole('link', { name: en.settings.title })).toHaveAttribute('href', '/settings');
  });

  it('shows its heading at once and rows of skeleton while the session loads', () => {
    const { client } = fakeApi({ 'GET /api/v1/me': () => new Promise(() => {}) });
    const { container } = renderWithSession(<SettingsScreen section="security" />, { client });

    expect(screen.getByRole('heading', { level: 1, name: nav.security.label })).toBeInTheDocument();
    expect(screen.getByTestId('session-skeleton')).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelectorAll('[data-skeleton-row]')).toHaveLength(6);
  });

  it('Account holds the identity check under the #identity anchor', async () => {
    const { client } = fakeApi(meRoute(testUser({ identityVerified: false })));
    const { container } = renderWithSession(<SettingsScreen section="account" />, { client });

    const group = await screen.findByRole('region', { name: en.identityCheck.title });
    expect(group).toHaveAttribute('id', 'identity');
    expect(container.querySelector('#identity')).toBe(group);
    expect(within(group).getByRole('heading', { level: 2 })).toHaveClass('type-label');
    expect(screen.getByRole('heading', { level: 1, name: nav.account.label })).toBeInTheDocument();
  });
});
