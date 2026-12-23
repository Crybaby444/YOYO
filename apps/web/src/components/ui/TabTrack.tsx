'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

export type TabItem<Key extends string> = { key: Key; label: string; count?: number | undefined };

/** How far from the edge of the screen the chosen tab stays, px. */
const EDGE = 24;

/** The ids that tie a tab to its panel: the track and the panels of one page share `base`. */
export const tabId = (base: string, key: string) => `${base}-${key}-tab`;
export const panelId = (base: string, key: string) => `${base}-${key}`;

/**
 * Tabs as one capsule (WAI-ARIA tabs: the arrows, Home and End move between them), each with how many it
 * holds; a zero is not shown. The accent pill slides to the tab a person opens, and simply stands under a tab
 * the page opened itself (`slides` false). Wider than the screen, the track scrolls sideways. `align="start"`
 * stands it on the column's left edge (the profile), otherwise it is centred.
 */
export function TabTrack<Key extends string>({
  base,
  label,
  tabs,
  current,
  onChange,
  slides,
  align = 'center',
}: {
  base: string;
  label: string;
  tabs: readonly TabItem<Key>[];
  current: Key;
  onChange(next: Key): void;
  slides: boolean;
  align?: 'center' | 'start';
}) {
  const track = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<Key, HTMLButtonElement>());
  // Flat and hit-testable, so a contrast check sees the pill under the tab's text. Until it is measured, the
  // chosen tab paints its own.
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const keys = tabs.map((tab) => tab.key).join(' ');
  useLayoutEffect(() => {
    const element = track.current;
    if (!element) return;
    const place = () => {
      const chosen = buttons.current.get(current);
      setPill(chosen ? { x: chosen.offsetLeft, w: chosen.offsetWidth } : null);
      // A track wider than the screen shows the chosen tab whole, with a little of its neighbour.
      const box = element.parentElement;
      if (!chosen || !box) return;
      const seen = box.getBoundingClientRect();
      const tab = chosen.getBoundingClientRect();
      if (tab.right > seen.right - EDGE) box.scrollLeft += tab.right - seen.right + EDGE;
      else if (tab.left < seen.left + EDGE) box.scrollLeft -= seen.left + EDGE - tab.left;
    };
    place();
    // The counts arrive after the first paint and widen the tabs: follow them.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(element);
    for (const button of buttons.current.values()) observer.observe(button);
    return () => observer.disconnect();
  }, [current, keys]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const at = tabs.findIndex((tab) => tab.key === current);
    const to = {
      ArrowRight: (at + 1) % tabs.length,
      ArrowLeft: (at - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    const next = to === undefined ? undefined : tabs[to];
    if (!next) return;
    event.preventDefault();
    onChange(next.key);
    buttons.current.get(next.key)?.focus({ preventScroll: true });
  }

  return (
    // The room around the capsule is for the focus ring: a scrolling box cuts what stands outside it.
    <div
      className={`pointer-events-none -mx-5 flex [scrollbar-width:none] sm:-mx-4 ${align === 'start' ? 'justify-start' : 'sm:justify-center-safe'} overflow-x-auto px-5 py-1.5 sm:px-4 [&::-webkit-scrollbar]:hidden`}
    >
      <div
        ref={track}
        role="tablist"
        aria-label={label}
        className="bg-canvas border-ink/15 rounded-pill pointer-events-auto relative flex w-max gap-0.5 border p-1 sm:gap-1"
      >
        <span
          aria-hidden="true"
          className={`bg-accent rounded-pill absolute top-1 bottom-1 left-0 ${
            slides
              ? 'transition-[transform,width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none'
              : ''
          }`}
          style={{ width: pill?.w ?? 0, transform: `translateX(${pill?.x ?? 0}px)`, opacity: pill ? 1 : 0 }}
        />
        {tabs.map(({ key, label: text, count = 0 }) => {
          const chosen = key === current;
          return (
            <button
              key={key}
              ref={(element) => {
                if (element) buttons.current.set(key, element);
                else buttons.current.delete(key);
              }}
              type="button"
              role="tab"
              id={tabId(base, key)}
              aria-selected={chosen}
              aria-controls={panelId(base, key)}
              tabIndex={chosen ? 0 : -1}
              onClick={() => onChange(key)}
              onKeyDown={onKeyDown}
              className={`rounded-pill relative inline-flex min-h-11 shrink-0 items-center gap-1 px-2.5 text-sm font-bold whitespace-nowrap min-[360px]:gap-1.5 min-[360px]:px-3 sm:gap-2 sm:px-5 sm:text-base ${slides ? 'transition-colors duration-300' : ''} ${
                chosen ? `text-accent-fg ${pill ? '' : 'bg-accent'}` : 'text-ink/70 hover:text-ink'
              }`}
            >
              {text}
              {count > 0 && (
                <span
                  className={`rounded-pill inline-flex h-[18px] min-w-[18px] items-center justify-center px-1 text-xs leading-none tabular-nums min-[360px]:px-1.5 ${slides ? 'transition-colors duration-300' : ''} ${
                    chosen
                      ? 'bg-[color-mix(in_srgb,var(--accent-fg)_22%,transparent)]'
                      : 'bg-ink/10 text-ink/70'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
