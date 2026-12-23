import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { stubMatchMedia } from '@/test/match-media';
import { renderWithSession } from '@/test/render';
import { ThemeToggle } from './ThemeToggle';
import { forgetProfileThemeSync, SyncThemeWithProfile } from './use-theme-choice';

/** A fake OS theme that can change while the page is open, like the real prefers-color-scheme. */
function osTheme(initial: 'light' | 'dark') {
  let dark = initial === 'dark';
  const listeners = new Set<() => void>();
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return query.includes('prefers-color-scheme: dark') ? dark : false;
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
  return {
    set(next: 'light' | 'dark') {
      dark = next === 'dark';
      act(() => listeners.forEach((listener) => listener()));
    },
  };
}

/** What the server renders for a stored choice (layout.tsx): `<html data-theme>`. */
function serverRendered(theme: 'light' | 'dark') {
  document.documentElement.dataset['theme'] = theme;
  document.cookie = `yoyo-theme=${theme}; path=/`;
}

function clearTheme() {
  forgetProfileThemeSync();
  document.cookie = 'yoyo-theme=; path=/; max-age=0';
  delete document.documentElement.dataset['theme'];
  stubMatchMedia(false);
}

const patches = (calls: { method: string; path: string; body?: unknown }[]) =>
  calls.filter((c) => c.method === 'PATCH');
const toggle = () => screen.getByRole('button', { name: /theme/i });

describe('ThemeToggle', () => {
  afterEach(clearTheme);

  it.each([
    ['en', en],
    ['lv', lv],
    ['ru', ru],
  ] as const)('%s: one button named with what a press does', async (locale, m) => {
    const user = userEvent.setup();
    osTheme('light');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, locale, hasSession: false });

    const button = screen.getByRole('button', { name: m.theme.toDark });
    expect(button).toHaveAttribute('title', m.theme.toDark);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await user.click(button);
    expect(screen.getByRole('button', { name: m.theme.toLight })).toBe(button);
  });

  it('no choice, OS light: the first press switches to dark and stores it', async () => {
    const user = userEvent.setup();
    osTheme('light');
    const { client, calls } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });
    expect(toggle()).toHaveAttribute('data-shows', 'light');

    await user.click(toggle());

    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.cookie).toContain('yoyo-theme=dark');
    expect(toggle()).toHaveAccessibleName(en.theme.toLight);
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(patches(calls)).toHaveLength(0); // a visitor: never to the profile
  });

  it('no choice, OS dark: the first press switches to light (never a press that changes nothing)', async () => {
    const user = userEvent.setup();
    osTheme('dark');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });
    expect(toggle()).toHaveAccessibleName(en.theme.toLight);

    await user.click(toggle());

    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(document.cookie).toContain('yoyo-theme=light');
    expect(toggle()).toHaveAccessibleName(en.theme.toDark);
  });

  it('flips back and forth: dark, light, dark', async () => {
    const user = userEvent.setup();
    osTheme('light');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });
    const seen: (string | undefined)[] = [];
    for (let i = 0; i < 3; i++) {
      await user.click(toggle());
      seen.push(document.documentElement.dataset['theme']);
    }
    expect(seen).toEqual(['dark', 'light', 'dark']);
  });

  it('starts from the stored choice the server rendered, even against the OS', () => {
    osTheme('light');
    serverRendered('dark');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, theme: 'dark', hasSession: false });
    expect(toggle()).toHaveAccessibleName(en.theme.toLight);
  });

  it('follows the OS while there is no choice; after a press the choice wins', async () => {
    const user = userEvent.setup();
    const os = osTheme('light');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });
    expect(toggle()).toHaveAccessibleName(en.theme.toDark);

    os.set('dark');
    expect(toggle()).toHaveAccessibleName(en.theme.toLight);
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false); // CSS follows the OS itself

    await user.click(toggle()); // dark on screen → light, stored
    expect(document.documentElement.dataset['theme']).toBe('light');
    os.set('light');
    os.set('dark');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(toggle()).toHaveAccessibleName(en.theme.toDark);
  });

  it('an old stored "system" behaves as no choice', () => {
    osTheme('dark');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, theme: 'system', hasSession: false });
    expect(toggle()).toHaveAccessibleName(en.theme.toLight);
  });

  it('works from the keyboard (Enter and Space)', async () => {
    const user = userEvent.setup();
    osTheme('light');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });

    await user.tab();
    expect(toggle()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    await user.keyboard(' ');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(toggle()).toHaveFocus();
  });

  it('draws both glyphs; CSS picks the moon on light and the sun on dark', () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });
    const icon = toggle().querySelector('svg') as SVGElement;
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon.querySelector('[data-glyph="moon"]')).toHaveClass(
      '[stroke:light-dark(currentColor,transparent)]',
    );
    expect(icon.querySelector('[data-glyph="sun"]')).toHaveClass(
      '[stroke:light-dark(transparent,currentColor)]',
    );
  });

  it('signed in: saves only the last of quick presses to the profile', async () => {
    const user = userEvent.setup();
    osTheme('light');
    const { client, calls } = fakeApi({
      ...meRoute(testUser()),
      'PATCH /api/v1/me': (body) => ({ status: 200, body: { user: testUser(body as object) } }),
    });
    renderWithSession(<ThemeToggle />, { client });
    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/me')).toBe(true));

    await user.click(toggle()); // dark
    await user.click(toggle()); // light
    await user.click(toggle()); // dark

    await waitFor(() => expect(patches(calls)).toHaveLength(1));
    expect(patches(calls)[0]).toMatchObject({ path: '/api/v1/me', body: { theme: 'dark' } });
  });

  it('is the only control: no Light / Dark / System choice anywhere', () => {
    const { client } = fakeApi(meRoute(null));
    const { container } = renderWithSession(<ThemeToggle />, { client, hasSession: false });
    expect(within(container).queryByRole('radio')).toBeNull();
    expect(within(container).queryByRole('menuitemradio')).toBeNull();
    expect(container.textContent).toBe('');
  });
});

describe('SyncThemeWithProfile', () => {
  afterEach(clearTheme);

  it('applies the theme saved in the profile when a person signs in on this device', async () => {
    const { client, calls } = fakeApi(meRoute(testUser({ theme: 'dark' })));
    renderWithSession(<SyncThemeWithProfile />, { client });

    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('dark'));
    expect(document.cookie).toContain('yoyo-theme=dark');
    expect(patches(calls)).toHaveLength(0);
  });

  it('the profile says "system" (no choice) and this browser chose: the browser’s choice is kept and saved', async () => {
    const { client, calls } = fakeApi({
      ...meRoute(testUser({ theme: 'system' })),
      'PATCH /api/v1/me': (body) => ({ status: 200, body: { user: testUser(body as object) } }),
    });
    serverRendered('light');
    renderWithSession(<SyncThemeWithProfile />, { client, theme: 'light' });

    await waitFor(() => expect(patches(calls)).toHaveLength(1));
    expect(patches(calls)[0]?.body).toEqual({ theme: 'light' });
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('neither the profile nor the browser has a choice: nothing is stored, the page follows the OS', async () => {
    const { client, calls } = fakeApi(meRoute(testUser({ theme: 'system' })));
    renderWithSession(<SyncThemeWithProfile />, { client });
    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/me')).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(patches(calls)).toHaveLength(0);
    expect(document.cookie).not.toContain('yoyo-theme');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('leaves a visitor’s theme alone', async () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SyncThemeWithProfile />, { client, hasSession: false });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.cookie).not.toContain('yoyo-theme');
  });

  it('a language switch mounts it afresh but applies the profile only once per page load (T-089)', async () => {
    const user = testUser({ theme: 'system' });
    const { client } = fakeApi(meRoute(user));
    const first = renderWithSession(<SyncThemeWithProfile />, { client });
    await waitFor(() => expect(first.queryClient.getQueryData(['session', 'me'])).toBeTruthy());
    first.unmount();

    // Meanwhile another device saved dark to the profile; the layout of the new language mounts.
    const { client: later } = fakeApi(meRoute({ ...user, theme: 'dark' }));
    const second = renderWithSession(<SyncThemeWithProfile />, { client: later });
    await waitFor(() => expect(second.queryClient.getQueryData(['session', 'me'])).toBeTruthy());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(document.cookie).not.toContain('yoyo-theme');
  });
});

describe('a choice made in another tab', () => {
  afterEach(clearTheme);

  it('is taken when the tab comes back, without a save of its own (T-089)', async () => {
    osTheme('light');
    const { client, calls } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });
    expect(toggle()).toHaveAccessibleName(en.theme.toDark);

    document.cookie = 'yoyo-theme=dark; path=/'; // the other tab
    act(() => void window.dispatchEvent(new Event('focus')));

    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(toggle()).toHaveAccessibleName(en.theme.toLight);
    expect(patches(calls)).toHaveLength(0);
  });

  it('this tab’s own press is not mistaken for one', async () => {
    const user = userEvent.setup();
    osTheme('light');
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ThemeToggle />, { client, hasSession: false });
    await user.click(toggle());
    act(() => void window.dispatchEvent(new Event('focus')));
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
