'use client';

import type { DatePeriod } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { dayRole, isBlockedDay, pickDay, type Range } from '@/lib/catalog/range';
import { useTwoMonths } from '@/components/ui/use-two-months';
import {
  addDays,
  monthGrid,
  monthKey,
  monthOf,
  sameDayIn,
  shiftMonth,
  utcDate,
  weekdayName,
  weekStartFor,
  type Month,
} from '@/lib/listings/calendar';
import { monthLabel } from '@/lib/month-label';
import { dateLocale } from '@/lib/deals/dates';

type Props = {
  value: Range | null;
  onChange(range: Range): void;
  /** `YYYY-MM-DD`; earlier days cannot be picked. */
  today: string;
  /** The last day that can be picked (how far ahead a rental may start). */
  lastDay?: string;
  /** Taken days: struck through, not pickable, and a period cannot cross them. */
  blocked?: DatePeriod[];
  /** Two months side by side on wider screens. */
  twoMonths?: boolean;
};

/**
 * A period picker as a date grid (WAI-ARIA grid, like the builder's calendar of plan 6b): click or
 * Enter the first day, then the last. Arrows move by a day or a week, Home/End to the week's ends,
 * Page Up/Down by a month. Taken days are struck through and named "taken"; the chosen days are
 * pressed buttons filled and outlined, the ends named "start" and "end", so colour is never the only sign.
 */
export function RangeCalendar({ value, onChange, today, lastDay, blocked = [], twoMonths = true }: Props) {
  const t = useTranslations('rangeCalendar');
  const locale = useLocale();
  const keysId = useId();
  const wide = useTwoMonths(twoMonths);
  const [view, setView] = useState<Month>(() => monthOf(value?.start ?? today));
  const [focused, setFocused] = useState(value?.start ?? today);
  const [hover, setHover] = useState<string | null>(null);
  const moveFocus = useRef(false);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const weekStart = weekStartFor(locale);
  const months = wide ? [view, shiftMonth(view, 1)] : [view];
  const firstMonth = monthKey(view);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    buttons.current.get(focused)?.focus();
  }, [focused, view]);

  const dayLabel = new Intl.DateTimeFormat(dateLocale(locale), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const monthHeading = monthLabel(locale);
  const weekdayLong = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });

  const unavailable = (day: string) =>
    day < today || (lastDay !== undefined && day > lastDay) || isBlockedDay(blocked, day);

  function goTo(day: string) {
    const lastShown = monthKey(months.at(-1)!);
    if (day.slice(0, 7) < firstMonth) setView(monthOf(day));
    else if (day.slice(0, 7) > lastShown) setView(shiftMonth(monthOf(day), -(months.length - 1)));
    moveFocus.current = true;
    setFocused(day);
  }

  function choose(day: string) {
    if (unavailable(day)) return;
    onChange(pickDay(value, day, blocked));
    setFocused(day);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const position = (weekday: number) => (weekday - weekStart + 7) % 7;
    const steps: Record<string, () => string> = {
      ArrowLeft: () => addDays(day, -1),
      ArrowRight: () => addDays(day, 1),
      ArrowUp: () => addDays(day, -7),
      ArrowDown: () => addDays(day, 7),
      Home: () => addDays(day, -position(utcDate(day).getUTCDay())),
      End: () => addDays(day, 6 - position(utcDate(day).getUTCDay())),
      PageUp: () => sameDayIn(day, shiftMonth(monthOf(day), -1)),
      PageDown: () => sameDayIn(day, shiftMonth(monthOf(day), 1)),
    };
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      goTo(step());
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(day);
    }
  }

  const header = monthGrid(view.year, view.month, weekStart)[0]!;

  return (
    <div className="flex flex-col gap-3">
      <p id={keysId} className="sr-only">
        {t('keys')}
      </p>
      <div className="flex items-center justify-between gap-3">
        <IconButton
          label={t('previous')}
          onClick={() => setView(shiftMonth(view, -1))}
          disabled={firstMonth <= today.slice(0, 7)}
        >
          <span aria-hidden="true">←</span>
        </IconButton>
        <p className="text-sm font-bold" aria-live="polite">
          {value?.end ? '' : value ? t('pickEnd') : t('pickStart')}
        </p>
        <IconButton label={t('next')} onClick={() => setView(shiftMonth(view, 1))}>
          <span aria-hidden="true">→</span>
        </IconButton>
      </div>
      <div
        className={`grid items-start gap-6 ${wide ? 'md:grid-cols-2' : ''}`}
        onPointerLeave={() => setHover(null)}
      >
        {months.map((month) => {
          const captionId = `${keysId}-${monthKey(month)}`;
          return (
            <table
              key={monthKey(month)}
              role="grid"
              aria-labelledby={captionId}
              className="w-full table-fixed border-separate border-spacing-y-1"
            >
              <caption
                id={captionId}
                className="font-display pb-2 text-left text-2xl leading-none font-black uppercase"
              >
                {monthHeading.format(utcDate(`${monthKey(month)}-01`))}
              </caption>
              <thead>
                <tr>
                  {header.map(({ date }) => (
                    <th key={date} scope="col" className="pb-1 text-center text-xs font-bold uppercase">
                      <abbr title={weekdayLong.format(utcDate(date))} className="no-underline">
                        {weekdayName(locale, date)}
                      </abbr>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthGrid(month.year, month.month, weekStart).map((week) => (
                  <tr key={week[0]!.date}>
                    {week.map(({ date, inMonth }) => {
                      if (!inMonth) return <td key={date} role="gridcell" />;
                      const off = unavailable(date);
                      const taken = isBlockedDay(blocked, date);
                      const role = dayRole(value, date, hover);
                      const chosen = role === 'start' || role === 'end' || role === 'inside';
                      const label = [
                        dayLabel.format(utcDate(date)),
                        taken ? t('taken') : date < today ? t('past') : off ? t('tooFar') : null,
                        role === 'start'
                          ? t('start')
                          : role === 'end'
                            ? t('end')
                            : role === 'inside'
                              ? t('selected')
                              : null,
                      ]
                        .filter(Boolean)
                        .join(', ');
                      // The chosen period is a flat soft-accent band behind the days (no gradients, DESIGN.md):
                      // full under the days between, half under the start and the end.
                      const band =
                        role === 'inside' || role === 'preview'
                          ? 'inset-x-0'
                          : role === 'start' && value?.end && value.end !== value.start
                            ? 'left-1/2 right-0'
                            : role === 'end' && value?.start !== value?.end
                              ? 'left-0 right-1/2'
                              : null;
                      return (
                        <td key={date} role="gridcell" aria-selected={chosen} className="relative p-0">
                          {band && (
                            <span aria-hidden="true" className={`bg-ink/10 absolute inset-y-0 ${band}`} />
                          )}
                          <button
                            ref={(element) => {
                              if (element) buttons.current.set(date, element);
                              else buttons.current.delete(date);
                            }}
                            type="button"
                            tabIndex={date === focused ? 0 : -1}
                            aria-label={label}
                            aria-pressed={chosen}
                            aria-disabled={off || undefined}
                            aria-describedby={keysId}
                            onClick={() => choose(date)}
                            onPointerEnter={() => setHover(off ? null : date)}
                            onKeyDown={(event) => onKeyDown(event, date)}
                            onFocus={() => setFocused(date)}
                            className={`ease-yoyo relative mx-auto grid aspect-square min-h-10 w-full max-w-11 place-items-center rounded-full border text-sm font-bold tabular-nums transition-[transform,background-color] duration-150 max-sm:min-h-11 ${
                              taken
                                ? 'text-ink/60 cursor-not-allowed border-transparent line-through decoration-2'
                                : off
                                  ? 'text-ink/60 cursor-default border-transparent'
                                  : role === 'start' || role === 'end'
                                    ? 'bg-accent text-accent-fg border-accent'
                                    : 'hover:border-ink border-transparent hover:-translate-y-0.5 active:scale-[0.92]'
                            } ${date === today ? 'outline-accent outline-2 outline-dashed' : ''}`}
                          >
                            {Number(date.slice(8, 10))}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })}
      </div>
    </div>
  );
}
