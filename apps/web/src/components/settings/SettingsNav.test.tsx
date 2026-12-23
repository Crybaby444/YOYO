import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { SettingsNav } from './SettingsNav';

const location = vi.hoisted(() => ({ pathname: '/settings/security' }));
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => location.pathname,
}));

const nav = en.settings.nav;
const SECTIONS = [
  [nav.profile.label, '/settings/profile'],
  [nav.account.label, '/settings/account'],
  [nav.security.label, '/settings/security'],
  [nav.notifications.label, '/settings/notifications'],
] as const;

describe('SettingsNav', () => {
  beforeEach(() => {
    location.pathname = '/settings/security';
  });

  it('rail: the account summary, then the four sections in order with the open one marked', async () => {
    const { client } = fakeApi(meRoute(testUser({ username: 'anna.b', email: 'anna@mail.lv' })));
    renderWithSession(<SettingsNav variant="rail" />, { client });

    const summary = await screen.findByTestId('settings-summary');
    expect(summary).toHaveTextContent('@anna.b');
    expect(summary).toHaveTextContent('anna@mail.lv');
    expect(summary).toHaveTextContent('AB'); // the monogram of "Anna Bērziņa"

    const links = within(screen.getByRole('navigation', { name: en.settings.title })).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual(SECTIONS);
    expect(screen.getByRole('link', { name: nav.security.label })).toHaveAttribute('aria-current', 'page');
    for (const label of [nav.profile.label, nav.account.label, nav.notifications.label]) {
      expect(screen.getByRole('link', { name: label })).not.toHaveAttribute('aria-current');
    }
  });

  it('list: each section is a row with its line, no row marked on the list itself', async () => {
    location.pathname = '/settings';
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SettingsNav variant="list" />, { client });

    await screen.findByTestId('settings-summary');
    const rows = within(screen.getByRole('navigation', { name: en.settings.title })).getAllByRole('link');
    expect(rows).toHaveLength(4);
    for (const [i, key] of (['profile', 'account', 'security', 'notifications'] as const).entries()) {
      expect(rows[i]).toHaveAttribute('href', SECTIONS[i]?.[1]);
      expect(rows[i]).toHaveTextContent(nav[key].label);
      expect(rows[i]).toHaveTextContent(nav[key].description);
      expect(rows[i]).not.toHaveAttribute('aria-current');
    }
  });

  it('shows the first name when no username is chosen yet', async () => {
    const { client } = fakeApi(meRoute(testUser({ name: 'Ilze Bērziņa', username: null })));
    renderWithSession(<SettingsNav variant="rail" />, { client });
    expect(await screen.findByTestId('settings-summary')).toHaveTextContent(/^IBIlze/);
  });

  it('offers an administrator only Security (the account is for the admin panel)', async () => {
    const { client } = fakeApi(meRoute(testUser({ role: 'ADMIN' })));
    renderWithSession(<SettingsNav variant="rail" />, { client });
    await screen.findByTestId('settings-summary');
    const links = within(screen.getByRole('navigation')).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/settings/security']);
  });

  it('speaks Latvian', async () => {
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SettingsNav variant="list" />, { client, locale: 'lv' });
    await screen.findByTestId('settings-summary');
    expect(screen.getByRole('navigation', { name: lv.settings.title })).toHaveTextContent(
      lv.settings.nav.notifications.description,
    );
  });
});
