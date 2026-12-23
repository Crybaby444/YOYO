'use client';

import { useEffect, useEffectEvent } from 'react';

const EVENT = 'yoyo:profile-tab';

/** Asks the profile's tabs to open one of them: a block outside them (the rating card) leads into a panel. */
export function openProfileTab(tab: string): void {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: tab }));
}

/** The tabs' side: `open` is called with the tab a block of the page asked for. */
export function useOpenProfileTab(open: (tab: string) => void): void {
  const onOpen = useEffectEvent(open);
  useEffect(() => {
    const listener = (event: Event) => onOpen((event as CustomEvent<string>).detail);
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, []);
}
