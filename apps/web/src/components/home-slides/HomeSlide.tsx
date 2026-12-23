import type { ReactNode } from 'react';

/**
 * Where a block's parts sit on the home's 12 columns (`home-grid`: composed, not a centred column). Below
 * lg every part takes the one column, at the left.
 *
 * - `full`: the whole row (a grid of tiles, a card that needs the width);
 * - `head` + `aside`: a heading row — the heading in the first seven columns, its line or link in the last four,
 *   on the heading's baseline side;
 * - `side` + `main`: a split — the heading (and its way on) in the first four columns, the content in the eight
 *   beside it.
 */
export const HOME_COLS = {
  full: 'col-span-full',
  head: 'col-span-full lg:col-span-7',
  aside: 'col-span-full lg:col-span-4 lg:col-start-9 lg:self-end',
  side: 'col-span-full flex flex-col items-start gap-6 lg:col-span-4 lg:self-start',
  main: 'col-span-full min-w-0 lg:col-span-8 lg:col-start-5',
} as const;

/**
 * One block of the home, laid out on the page's 12 columns (`home-grid`), read from the left. Only the first one
 * fills the screen (less the floating header's room); the others are as high as what they hold, with the chapter
 * interval above and below (`page-chapter`: tight, so no empty band opens between two blocks — owner,
 * 2026-12-18: "слишком отцентровано и много пустого места"). No snapping. Every block stands on the page's one
 * ground, in light and in dark (owner, 2026-12-14): `ruled` draws the hairline above a block, which is all that
 * sets it off from the one before.
 */
export function HomeSlide({
  id,
  labelledBy,
  first = false,
  ruled = false,
  children,
}: {
  id: string;
  labelledBy: string;
  first?: boolean;
  ruled?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      data-home-slide={id}
      className={`relative flex flex-col ${first ? 'min-h-[calc(100svh-72px)] lg:min-h-[calc(100svh-84px)]' : ''} ${ruled ? 'border-ink/15 border-t' : ''}`}
    >
      <div
        className={`page home-grid flex-1 ${first ? 'hero-room grid-rows-[minmax(0,1fr)_auto]' : 'page-chapter'}`}
      >
        {children}
      </div>
    </section>
  );
}
