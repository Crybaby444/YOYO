'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useHideOnScroll } from '@/lib/motion/use-hide-on-scroll';
import type { SectionId } from './sections';

/** Where a section counts as "being read": just under the tabs. */
const READ_LINE = 160;

/**
 * The row of section tabs under the item's top: plain anchor links, sticky under the header
 * (and up to the top while the header is away), the section being read marked `aria-current` (scroll-spy).
 * On a phone the row scrolls sideways and keeps the current tab in view. Flat: type and one ink underline
 * on a hairline, on the page's ground.
 */
export function SectionTabs({ ids }: { ids: readonly SectionId[] }) {
  const t = useTranslations('item.sections');
  const [current, setCurrent] = useState<SectionId | undefined>(ids[0]);
  const headerAway = useHideOnScroll();
  const row = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let frame = 0;
    const spy = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let reading: SectionId | undefined = ids[0];
        for (const id of ids) {
          const section = document.getElementById(id);
          if (section && section.getBoundingClientRect().top <= READ_LINE) reading = id;
        }
        setCurrent(reading);
      });
    };
    spy();
    window.addEventListener('scroll', spy, { passive: true });
    window.addEventListener('resize', spy);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', spy);
      window.removeEventListener('resize', spy);
    };
  }, [ids]);

  // The current tab stays in view in a row wider than the phone (sideways only: the page itself does not move).
  useEffect(() => {
    const list = row.current;
    const tab = list?.querySelector<HTMLElement>('[aria-current]');
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const left = tab.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + tab.offsetWidth > list.scrollLeft + list.clientWidth)
      list.scrollTo({ left: Math.max(0, left - 16) });
  }, [current]);

  return (
    <nav
      aria-label={t('label')}
      data-section-tabs=""
      className={`bg-canvas border-ink/15 sticky z-20 -mx-5 border-b px-5 transition-[top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none max-lg:mt-8 sm:mx-0 sm:px-0 ${
        headerAway ? 'top-0' : 'top-[76px] lg:top-20'
      }`}
    >
      <ul
        ref={row}
        className="flex [scrollbar-width:none] gap-6 overflow-x-auto [&::-webkit-scrollbar]:hidden"
      >
        {ids.map((id) => (
          <li key={id} className="shrink-0">
            <a
              href={`#${id}`}
              aria-current={id === current ? 'location' : undefined}
              onClick={() => setCurrent(id)}
              className={`relative -mb-px flex min-h-12 items-center border-b-2 text-sm font-bold whitespace-nowrap transition-colors duration-200 max-sm:min-w-11 max-sm:justify-center max-sm:after:absolute max-sm:after:-inset-x-2 max-sm:after:inset-y-0 ${
                id === current ? 'border-ink text-ink' : 'text-ink/70 hover:text-ink border-transparent'
              }`}
            >
              {t(id)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
