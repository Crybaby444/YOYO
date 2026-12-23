'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

/** The part of the Navigation API this hook uses (Chromium, Safari 26+, Firefox 147+). */
type TraverseEvent = Event & {
  navigationType: 'push' | 'replace' | 'reload' | 'traverse';
  cancelable: boolean;
  destination: { index: number };
};
type NavigationLike = EventTarget & { currentEntry: { index: number } | null };

function navigationApi(): NavigationLike | null {
  return (window as { navigation?: NavigationLike }).navigation ?? null;
}

/** Whether a click on this link would leave the page for another one inside the site. */
function leavingHref(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = (event.target as Element | null)?.closest?.('a[href]');
  if (!(link instanceof HTMLAnchorElement)) return null;
  if (link.target && link.target !== '_self') return null;
  if (link.hasAttribute('download')) return null;
  const to = new URL(link.href, window.location.href);
  if (to.origin !== window.location.origin) return null;
  if (to.pathname === window.location.pathname && to.search === window.location.search) return null;
  return `${to.pathname}${to.search}${to.hash}`;
}

type Pending = { href: string } | { steps: number };

/**
 * Keeps unsaved changes from being lost by leaving the page. While `dirty`:
 * - a click on a link to another page of the site is held and `pending` says so, so the page asks in its own
 *   dialog (never `window.confirm`); `leave()` goes where the link pointed, `stay()` forgets it;
 * - Back and Forward are held the same way, before the address changes (the Navigation API's `navigate`
 *   event: by `popstate` the router has already swapped the page). Where the browser has no Navigation
 *   API they go without asking;
 * - reloading or closing the tab asks the browser's own question (the only one a page may ask then).
 * Links that open elsewhere (a new tab, a download, another site, the same page) are left alone.
 */
export function useLeaveGuard(dirty: boolean) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const state = useRef({ dirty, leaving: false });

  useEffect(() => {
    state.current.dirty = dirty;
  }, [dirty]);

  useEffect(() => {
    const guard = state.current;
    const holding = () => guard.dirty && !guard.leaving;
    const onClick = (event: MouseEvent) => {
      if (!holding()) return;
      const href = leavingHref(event);
      if (!href) return;
      // Captured on the document, before Next's own link handler: neither the browser nor the router moves.
      event.preventDefault();
      event.stopPropagation();
      setPending({ href });
    };
    const navigation = navigationApi();
    const onNavigate = (event: Event) => {
      const traverse = event as TraverseEvent;
      if (!holding() || traverse.navigationType !== 'traverse' || !traverse.cancelable) return;
      const from = navigation?.currentEntry?.index;
      if (from === undefined) return;
      traverse.preventDefault();
      setPending({ steps: traverse.destination.index - from });
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (holding()) event.preventDefault();
    };
    document.addEventListener('click', onClick, true);
    navigation?.addEventListener('navigate', onNavigate);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      navigation?.removeEventListener('navigate', onNavigate);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  const stay = useCallback(() => setPending(null), []);
  const leave = useCallback(() => {
    if (!pending) return;
    state.current.leaving = true;
    setPending(null);
    if ('href' in pending) router.push(pending.href);
    else window.history.go(pending.steps);
  }, [pending, router]);

  return { pending: pending !== null, stay, leave };
}
