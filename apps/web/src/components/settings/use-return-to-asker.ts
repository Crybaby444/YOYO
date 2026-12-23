'use client';

import type { PublicUser } from '@yoyo/shared';
import { useCallback } from 'react';
import { useRouter } from '@/i18n/navigation';
import { safeNext } from '@/lib/session/safe-next';
import { completeProfileHref, profileFinished } from './sections';

/**
 * Renting, lending and paying send a person with an unfinished profile here with `?next=` (IdentityNotice).
 * Call this with the saved account: it goes back to that page, or on to what is still missing first.
 * Without `?next=` nobody is waiting and the person stays in the settings.
 */
export function useReturnToAsker(): (saved: PublicUser) => void {
  const router = useRouter();
  return useCallback(
    (saved: PublicUser) => {
      const next = safeNext(new URLSearchParams(window.location.search).get('next'));
      if (next === '/') return;
      router.replace(profileFinished(saved) ? next : completeProfileHref(saved, next));
    },
    [router],
  );
}
