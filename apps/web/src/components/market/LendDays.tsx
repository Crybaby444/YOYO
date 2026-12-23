'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { MONTH, MONTH_DAYS, moveDay, paintDays, toggleDay, weekdayOf } from '@/lib/lend/estimate';

/** The keys that move the focus on the month's grid. */
const MOVES = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

/**
 * The next month's first days after the last one, so the last week is full and no cell stands empty (owner,
 * 2026-12-17: «продолжи с 1 числа»). They are only drawn: not buttons, hidden from screen readers, never
 * chosen or counted, and a drag or the arrows pass them by (they carry no `data-lend-day`).
 */
export const SPILL: readonly number[] = Array.from(
  { length: (7 - ((MONTH.firstWeekday + MONTH.days) % 7)) % 7 },
  (_, i) => i + 1,
);

/** The hairlines between the days: each cell draws its right and bottom edge, the grid's frame the rest. */
const CELL =
  'border-ink/15 border-r border-b [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0';

type Drag = { from: number; choose: boolean; before: readonly number[]; moved: boolean };

/**
 * The days a thing is out, on a month's calendar (owner, 2026-12-15: «календарь, в котором можно выбрать
 * поля», instead of four named paces). A model month (lib/lend/estimate.ts `MONTH`): 30 days, Monday first, with
 * no month name, because the figure is "a month like any". Every day is a native button that turns over
 * (aria-pressed), named in full for a screen reader ("Saturday 6, chosen"). A chosen day is filled with the
 * accent (black in light, its light counterpart in dark); the others stand on the ground, drawn by hairlines.
 * No gradient, no second ground. After day 30 the last week runs on into the next month (1, 2, 3 …) in quiet ink:
 * drawn, never chosen (`SPILL`).
 *
 * - Tap or click turns one day over. Dragging (a mouse, a pen, or a finger moved along a week) paints every day
 *   between the first and the current one the way the first day went; up and down on a phone still scroll.
 * - Keyboard: the grid is one Tab stop; arrows move a day or a week, Home and End go to the week's ends,
 *   Space and Enter turn the day over.
 * - On a phone the grid runs to the card's edges (the calculator gives this panel no side padding there), and the
 *   card to the screen's, so a day is at least 44px square from 320px up (320 / 7 ≈ 45.7px).
 */
export function LendDays({
  chosen,
  onChange,
}: {
  chosen: readonly number[];
  onChange(days: number[]): void;
}) {
  const t = useTranslations('market.lend');
  const [focusDay, setFocusDay] = useState<number>(chosen[0] ?? 1);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const drag = useRef<Drag | null>(null);
  const skipClick = useRef(false);

  const go = (day: number) => {
    setFocusDay(day);
    buttons.current.get(day)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, day: number) => {
    if (!MOVES.has(event.key)) return;
    event.preventDefault();
    go(moveDay(day, event.key));
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>, day: number) => {
    if (event.button !== 0) return;
    skipClick.current = false;
    drag.current = { from: day, choose: !chosen.includes(day), before: chosen, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now) return;
    const under = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-lend-day]');
    const day = Number(under?.dataset['lendDay']);
    if (!day || (day === now.from && !now.moved)) return;
    now.moved = true;
    onChange(paintDays(now.before, now.from, day, now.choose));
  };

  const endDrag = () => {
    // A drag has done its work: the click that follows it must not turn the first day back.
    skipClick.current = drag.current?.moved ?? false;
    drag.current = null;
  };

  const onClick = (day: number) => {
    setFocusDay(day);
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    onChange(toggleDay(chosen, day));
  };

  const weekdays = Array.from({ length: 7 }, (_, weekday) => weekday);

  return (
    <fieldset data-lend-days="" className="flex min-w-0 flex-col gap-2">
      <legend className="sr-only">{t('days')}</legend>
      <div>
        <div aria-hidden="true" className="grid grid-cols-7 pb-1.5 text-center text-xs font-bold">
          {weekdays.map((weekday) => (
            <span key={weekday} className={weekday >= 5 ? '' : 'opacity-75'}>
              {t('weekdayShort', { weekday: String(weekday) })}
            </span>
          ))}
        </div>
        <div
          data-lend-month-grid=""
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={endDrag}
          className="border-ink/15 sm:rounded-media grid touch-pan-y grid-cols-7 overflow-hidden border-y select-none sm:border-x"
        >
          {MONTH_DAYS.map((day) => {
            const on = chosen.includes(day);
            const weekday = t('weekday', { weekday: String(weekdayOf(day)) });
            return (
              <button
                key={day}
                type="button"
                data-lend-day={day}
                ref={(el) => {
                  if (el) buttons.current.set(day, el);
                  else buttons.current.delete(day);
                }}
                tabIndex={day === focusDay ? 0 : -1}
                aria-pressed={on}
                aria-label={t(on ? 'dayChosen' : 'day', { weekday, day })}
                onClick={() => onClick(day)}
                onKeyDown={(event) => onKeyDown(event, day)}
                onPointerDown={(event) => onPointerDown(event, day)}
                className={`${CELL} focus-visible:outline-accent aria-pressed:focus-visible:outline-accent-fg flex h-11 min-w-0 cursor-pointer items-center justify-center text-sm font-bold tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-4 sm:h-12 ${on ? 'bg-accent text-accent-fg' : 'text-ink hover:bg-ink/[0.06]'}`}
              >
                {day}
              </button>
            );
          })}
          {SPILL.map((day) => (
            <span
              key={`next-${day}`}
              aria-hidden="true"
              data-lend-spill={day}
              className={`${CELL} text-ink/60 flex h-11 min-w-0 cursor-default items-center justify-center text-sm font-normal tabular-nums sm:h-12`}
            >
              {day}
            </span>
          ))}
        </div>
      </div>
      <div className="flex min-h-11 items-center justify-between gap-3 px-5 sm:px-0">
        <span data-lend-count="" className="text-sm font-bold tabular-nums">
          {t('daysCount', { count: chosen.length })}
        </span>
        <button
          type="button"
          onClick={() => onChange([])}
          disabled={chosen.length === 0}
          className="focus-visible:outline-accent min-h-11 cursor-pointer rounded-full px-2 text-sm font-bold underline underline-offset-4 focus-visible:outline-2 disabled:cursor-default disabled:no-underline disabled:opacity-55"
        >
          {t('clear')}
        </button>
      </div>
    </fieldset>
  );
}
