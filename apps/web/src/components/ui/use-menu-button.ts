'use client';

import { type KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EASE_YOYO, prefersReducedMotion } from '@/lib/motion';

/** Keeps the menu inside the viewport: this far from its edges at least, in px. */
const EDGE = 8;
/** Letters typed within this time make one type-ahead search. */
const TYPEAHEAD_MS = 600;

type MenuPlacement = { left: number; above: boolean; originX: number };

/**
 * The header's small menus — the language and the country (owner, 2026-11-29: "choose the country the same way
 * as the language") — share one behaviour (WAI-ARIA menu button with menuitemradio items):
 *
 * - the menu opens under its pill (above it when there is no room below), its right edge on the pill's, moved
 *   in so it never leaves a 320px screen; measured before the browser paints;
 * - it scales and fades in from the pill and out again (nothing with reduced motion);
 * - the focus goes to the current item (or the first / last one from the arrows on the pill);
 * - arrows, Home and End move; Space picks; Escape closes and gives the focus back; Tab closes; typing jumps to
 *   the next item whose text, `lang` or `data-typeahead` starts with the letters;
 * - a click or a tap anywhere else closes it.
 */
export function useMenuButton() {
  const [open, setOpen] = useState(false);
  /** Shown (in the page and visible): true while open and while the closing animation plays. */
  const [shown, setShown] = useState(false);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  const focusOn = useRef<'current' | 'first' | 'last'>('current');
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);
  const typed = useRef({ text: '', at: 0 });

  const items = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);

  /** Plays the menu in (scale and fade from the pill) or out; nothing when motion is not welcome. */
  const animate = useCallback((direction: 'in' | 'out', done?: () => void) => {
    const menu = menuRef.current;
    animation.current?.cancel();
    animation.current = null;
    if (!menu || typeof menu.animate !== 'function' || prefersReducedMotion()) {
      done?.();
      return;
    }
    const above = menu.dataset['above'] === 'true';
    const hidden = { opacity: 0, transform: `translateY(${above ? 6 : -6}px) scale(0.9)` };
    const visible = { opacity: 1, transform: 'none' };
    const run = menu.animate(direction === 'in' ? [hidden, visible] : [visible, hidden], {
      duration: direction === 'in' ? 220 : 180,
      easing: EASE_YOYO,
      fill: 'both',
    });
    animation.current = run;
    run.onfinish = () => {
      if (animation.current !== run) return;
      animation.current = null;
      done?.();
      run.cancel();
    };
  }, []);

  const openMenu = (where: 'current' | 'first' | 'last') => {
    focusOn.current = where;
    setOpen(true);
    setShown(true);
  };

  const closeMenu = useCallback(
    ({ refocus, instant = false }: { refocus: boolean; instant?: boolean }) => {
      setOpen(false);
      if (refocus) buttonRef.current?.focus({ preventScroll: true });
      if (instant) {
        animation.current?.cancel();
        animation.current = null;
        setShown(false);
      } else {
        animate('out', () => setShown(false));
      }
    },
    [animate],
  );

  // Where the menu goes: under the pill (or above it, when there is no room below), its right edge on
  // the pill's, moved in so it never leaves a 320px screen. Measured before the browser paints.
  useLayoutEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    const menu = menuRef.current;
    const button = buttonRef.current;
    if (!root || !menu || !button) return;
    const pill = button.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const viewport = document.documentElement.clientWidth || window.innerWidth;
    const left = Math.max(EDGE, Math.min(pill.right - width, viewport - EDGE - width));
    const below = window.innerHeight - pill.bottom;
    const above = below < height + EDGE && pill.top > below;
    setPlacement({ left: left - box.left, above, originX: pill.left + pill.width / 2 - left });
  }, [open]);

  // Once placed: animate in and put the focus on the current (or first, or last) item. A layout effect, so
  // the first painted frame is already the start of the animation (no flash of the menu).
  useLayoutEffect(() => {
    if (!open || !placement) return;
    const list = items();
    const index =
      focusOn.current === 'first'
        ? 0
        : focusOn.current === 'last'
          ? list.length - 1
          : list.findIndex((item) => item.getAttribute('aria-checked') === 'true');
    list[Math.max(0, index)]?.focus({ preventScroll: true });
    animate('in');
  }, [open, placement, animate]);

  // A click or a tap anywhere else closes the menu.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeMenu({ refocus: false });
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, closeMenu]);

  useEffect(() => () => animation.current?.cancel(), []);

  function onButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu(event.key === 'ArrowDown' ? 'first' : 'last');
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (to: number) => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus({ preventScroll: true });
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(list.length - 1);
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu({ refocus: true });
    } else if (event.key === 'Tab') {
      closeMenu({ refocus: false });
    } else if (event.key === ' ') {
      // Links answer Enter by themselves; a menu item answers Space too.
      event.preventDefault();
      (document.activeElement as HTMLElement | null)?.click();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Type-ahead: the next item whose name (or code) starts with what was typed.
      const now = Date.now();
      const key = event.key.toLocaleLowerCase();
      const find = (text: string, from: number) => {
        const order = [...list.slice(from), ...list.slice(0, from)];
        return order.find((item) =>
          [
            item.textContent ?? '',
            item.getAttribute('lang') ?? '',
            item.getAttribute('data-typeahead') ?? '',
          ].some((label) => label.toLocaleLowerCase().startsWith(text)),
        );
      };
      let text = now - typed.current.at < TYPEAHEAD_MS ? typed.current.text + key : key;
      // More letters refine the search from the item in focus; one letter moves on to the next match.
      let found = text.length > 1 ? find(text, Math.max(0, index)) : find(text, index + 1);
      if (!found && text.length > 1) {
        text = key;
        found = find(text, index + 1);
      }
      typed.current = { text, at: now };
      if (found) {
        event.preventDefault();
        found.focus({ preventScroll: true });
      }
    }
  }

  return {
    open,
    shown,
    placement,
    rootRef,
    buttonRef,
    menuRef,
    openMenu,
    closeMenu,
    onButtonKeyDown,
    onMenuKeyDown,
  };
}

/** The pill of a header menu (the language, the country): the same face for both. */
export const MENU_PILL =
  'group border-ink/15 hover:border-ink/50 bg-surface text-ink rounded-pill ease-yoyo aria-expanded:bg-ink/[0.06] inline-flex h-11 min-w-11 sm:h-10 sm:min-w-10 items-center justify-center gap-1.5 border px-2.5 pl-2 text-xs font-bold tracking-[0.06em] uppercase transition-transform duration-150 select-none hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.94] sm:pr-2 sm:pl-1.5';
/** Inside the header's group of preferences: no outline of its own from lg. */
export const MENU_PILL_GROUPED = 'lg:hover:bg-ink/[0.06] lg:h-9 lg:border-transparent lg:bg-transparent';
/** The open menu's panel and its items. */
export const MENU_PANEL =
  'border-ink/15 bg-surface rounded-media absolute z-40 flex w-48 flex-col gap-0.5 border p-1.5 [filter:drop-shadow(0_0_0.6px_var(--sticker-edge))]';
export const MENU_ITEM =
  'rounded-pill ease-yoyo hover:bg-ink/[0.06] focus-visible:bg-ink/[0.06] flex min-h-10 w-full items-center gap-3 px-3 text-left text-sm font-bold outline-offset-0 transition-[background-color,transform] duration-150 select-none active:scale-[0.98]';
