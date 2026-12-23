'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** How much of the neighbour stays in sight beside the chosen link, px. */
const NEIGHBOUR = 24;

/** Scrolls the row as little as shows the chosen link whole, to the start of a link: the row snaps to those. */
function showChosen(list: HTMLUListElement) {
  const chosen = list.querySelector('[aria-current="page"]')?.getBoundingClientRect();
  if (!chosen) return;
  const frame = list.getBoundingClientRect();
  const start = frame.left + (parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0);
  if (chosen.right + NEIGHBOUR <= frame.right && chosen.left >= frame.left) return;
  for (const item of list.children) {
    const move = item.getBoundingClientRect().left - start;
    if (chosen.right - move + NEIGHBOUR > frame.right && item.getBoundingClientRect().left < chosen.left)
      continue;
    list.scrollLeft += move;
    return;
  }
}

/**
 * A list in one row that scrolls sideways: a page opened on a link far along the row shows that link, not the
 * row's start. Only the row moves, never the page.
 */
export function ChosenInSight({ className, children }: { className: string; children: ReactNode }) {
  const row = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const list = row.current;
    if (!list) return;
    showChosen(list);
    // A phone turned on its side, a window made narrower: the row has a new end.
    if (typeof ResizeObserver === 'undefined') return;
    const turned = new ResizeObserver(() => showChosen(list));
    turned.observe(list);
    return () => turned.disconnect();
  });
  return (
    <ul ref={row} className={className}>
      {children}
    </ul>
  );
}
