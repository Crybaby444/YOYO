'use client';

import { useEffect, type RefObject } from 'react';

/** Less than this is a browser's bar coming or going, not a keyboard. */
const KEYBOARD_MIN = 120;
/** Air between the main button and the keyboard, and between the field's name and the top of the screen. */
const AIR = 12;
/** The field's own name above it (14px label and its gap). */
const LABEL = 28;

/**
 * Keeps the keyboard off what the person needs now: on iOS, and in Chrome on Android by default, the
 * keyboard lies over the page and only the visual viewport shrinks, so the browser shows the active field but may
 * leave the main button under the keys. While it is up the frame gets that much room at its end, and the page
 * scrolls just enough for the active field and the form's main button to be in view together; when the two do not
 * fit, the field alone with its name. Nothing moves when both are already in view, and nothing on a computer.
 */
export function useKeyboardRoom(frame: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const place = () => {
      const root = frame.current;
      if (!root) return;
      const keyboard = window.innerHeight - viewport.height * viewport.scale;
      // A pinch zoom shrinks the viewport too; the person is steering then.
      const open = keyboard > KEYBOARD_MIN && viewport.scale < 1.05;
      root.style.paddingBottom = open ? `${Math.round(keyboard)}px` : '';
      if (!open) return;
      const field = document.activeElement;
      if (!(field instanceof HTMLInputElement) || !root.contains(field)) return;
      const button = field.form?.querySelector('button[type="submit"]');
      const top = viewport.offsetTop;
      const bottom = top + viewport.height;
      const name = field.getBoundingClientRect().top - LABEL;
      const end = (button ?? field).getBoundingClientRect().bottom + AIR;
      if (name >= top && end <= bottom) return;
      // Both, as high as needed for the button; or the field's name at the top.
      const by = Math.min(end - bottom, name - top);
      window.scrollBy({ top: by, behavior: 'instant' });
    };

    viewport.addEventListener('resize', place);
    document.addEventListener('focusin', place);
    return () => {
      viewport.removeEventListener('resize', place);
      document.removeEventListener('focusin', place);
    };
  }, [frame]);
}
