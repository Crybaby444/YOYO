'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/** The gap under the header (top-24), as the other sticky columns of the site. */
const TOP = 96;
/** The air kept under a column taller than the screen once its end is in view. */
const BOTTOM = 24;

/**
 * The item page's side column, sticky from the laptop width. A column that fits the screen sticks under the
 * header; a taller one (the calendar open) scrolls with the page until its
 * end is in view and sticks there, so nothing in it is ever out of reach and nothing scrolls inside it.
 */
export function StickySide({ children, className = '' }: { children: ReactNode; className?: string }) {
  const side = useRef<HTMLElement>(null);
  const [top, setTop] = useState(TOP);

  useEffect(() => {
    const element = side.current;
    if (!element) return;
    const place = () => setTop(Math.min(TOP, window.innerHeight - element.offsetHeight - BOTTOM));
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(element);
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, []);

  return (
    <aside ref={side} style={{ top }} className={`self-start lg:sticky ${className}`}>
      {children}
    </aside>
  );
}
