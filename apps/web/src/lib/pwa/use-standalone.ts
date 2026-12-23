'use client';

import { useSyncExternalStore } from 'react';

const QUERY = '(display-mode: standalone)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function snapshot() {
  // iOS Safari reports a home-screen app through navigator.standalone, not the media query.
  return (
    window.matchMedia(QUERY).matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * True inside the installed app (PWA, `display-mode: standalone`), false in a browser tab and on the server.
 * The bottom tab bar exists only there (owner, 2026-12-10); a website on a phone navigates by the header's menu.
 */
export function useStandalone() {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
