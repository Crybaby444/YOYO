'use client';

import { useEffect, useState } from 'react';
import { useHideOnScroll } from '@/lib/motion/use-hide-on-scroll';

export type Side = 'rent' | 'lend';

const SIDES: readonly Side[] = ['rent', 'lend'];

/** Where a part counts as "being read": just under the header and the switch. */
const READ_LINE = 200;

/**
 * The two-way switch of How it works: two
 * anchor links in one pill, `#rent` and `#lend`. Both parts are on the page; a link scrolls to its part, and
 * the part being read is filled with the accent (`aria-current`). Sticky under the header (up to the top
 * while the header is away). Flat: a hairline capsule on the page's ground.
 */
export function SideSwitch({ label, names }: { label: string; names: Record<Side, string> }) {
  const [current, setCurrent] = useState<Side>('rent');
  const headerAway = useHideOnScroll();

  useEffect(() => {
    let frame = 0;
    const spy = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let reading: Side = 'rent';
        for (const side of SIDES) {
          const rect = document.getElementById(side)?.getBoundingClientRect();
          // A part not laid out (no height) is not being read.
          if (rect && rect.height > 0 && rect.top <= READ_LINE) reading = side;
        }
        setCurrent(reading);
      });
    };
    spy();
    window.addEventListener('scroll', spy, { passive: true });
    window.addEventListener('resize', spy);
    window.addEventListener('hashchange', spy);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', spy);
      window.removeEventListener('resize', spy);
      window.removeEventListener('hashchange', spy);
    };
  }, []);

  return (
    <nav
      aria-label={label}
      data-side-switch=""
      className={`pointer-events-none sticky z-20 flex justify-center py-3 transition-[top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none max-sm:justify-start max-sm:px-5 ${
        headerAway ? 'top-0' : 'top-[76px] lg:top-20'
      }`}
    >
      <ul className="bg-canvas border-ink/25 rounded-pill pointer-events-auto flex gap-1 border p-1">
        {SIDES.map((side) => {
          const active = side === current;
          return (
            <li key={side}>
              <a
                href={`#${side}`}
                aria-current={active ? 'location' : undefined}
                onClick={() => setCurrent(side)}
                className={`rounded-pill ease-yoyo flex min-h-11 min-w-32 items-center justify-center px-6 text-sm font-bold tracking-[0.03em] uppercase transition-colors duration-200 motion-reduce:transition-none sm:min-w-40 sm:text-base ${
                  active ? 'bg-accent text-accent-fg' : 'text-ink/75 hover:text-ink hover:bg-ink/[0.06]'
                }`}
              >
                {names[side]}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
