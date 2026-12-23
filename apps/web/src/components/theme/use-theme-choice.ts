'use client';

import type { ResolvedTheme, ThemePreference } from '@yoyo/shared';
import { useCallback, useEffect, useRef } from 'react';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import type { Point } from './switch-theme';
import { useTheme } from './ThemeProvider';

/** Quick changes (dark, light, dark) reach the profile as one save of the last choice. */
const SAVE_DELAY_MS = 400;

/**
 * Changing the theme as a person's choice: on screen and in the cookie at once, and for a signed-in
 * person also in their profile (PATCH /me), so it follows them to other devices (SyncThemeWithProfile).
 * A failed save leaves the screen as chosen; the cookie still remembers it on this device.
 */
export function useThemeChoice(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  choose(next: ResolvedTheme, origin?: Point): void;
} {
  const { preference, resolved, setPreference } = useTheme();
  const { status, setUser } = useSession();
  const client = useApiClient();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const choose = useCallback(
    (next: ResolvedTheme, origin?: Point) => {
      setPreference(next, origin ? { origin } : {});
      if (status !== 'authenticated') return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        unwrap(client.PATCH('/api/v1/me', { body: { theme: next } }))
          .then(({ user }) => setUser(user))
          .catch(() => {});
      }, SAVE_DELAY_MS);
    },
    [client, setPreference, setUser, status],
  );

  return { preference, resolved, choose };
}

/**
 * Once per signed-in person on this device (sign-in, or a page loaded signed in), the profile and this
 * browser agree on one theme:
 * - the profile holds a choice (light or dark): it wins, on screen and in the cookie, without the circle;
 * - the profile says "system" (the default, or an old stored "system": no choice) but this browser has a
 *   choice: the browser's is kept and saved to the profile, so picking dark before signing up is not
 *   undone by the new account;
 * - neither has a choice: nothing happens, the page follows the OS.
 *
 * A language switch mounts the layout (and this) afresh, but it is not a new page load: the person it was done
 * for is remembered for the whole page (module scope), so a theme saved from another device meanwhile no longer
 * lands half-way through a language switch. Signing out forgets it.
 */
let appliedFor: string | null = null;

/** Tests only: a fresh page load. */
export function forgetProfileThemeSync(): void {
  appliedFor = null;
}

export function SyncThemeWithProfile(): null {
  const { status, user, setUser } = useSession();
  const client = useApiClient();
  const { preference, setPreference } = useTheme();

  useEffect(() => {
    if (!user) {
      if (status === 'anonymous') appliedFor = null;
      return;
    }
    if (appliedFor === user.id) return;
    appliedFor = user.id;
    if (user.theme === preference) return;
    if (user.theme === 'system') {
      unwrap(client.PATCH('/api/v1/me', { body: { theme: preference } }))
        .then(({ user: saved }) => setUser(saved))
        .catch(() => {});
      return;
    }
    setPreference(user.theme, { animate: false });
  }, [status, user, preference, setPreference, client, setUser]);

  return null;
}
