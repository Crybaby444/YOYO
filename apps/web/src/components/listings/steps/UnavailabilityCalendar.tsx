'use client';

import type { DatePeriod } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { useTwoMonths } from '@/components/ui/use-two-months';
import {
  addDays,
  isUnavailable,
  monthGrid,
  monthKey,
  monthOf,
  sameDayIn,
  shiftMonth,
  toggleDay,
  toggleRange,
  utcDate,
  weekdayName,
  weekStartFor,
  type Month,
} from '@/lib/listings/calendar';
import { plainDates } from '@/lib/deals/dates';
import { monthLabel } from '@/lib/month-label';

type Props = {
  periods: DatePeriod[];
  /** Today where the listing is (`YYYY-MM-DD`); earlier days cannot be marked. */
  today: string;
  onChange(periods: DatePeriod[]): void;
  readOnly: boolean;
};

/**
 * The days a listing is not available, as a date grid (one month on a phone, two on wider screens).
 * Keyboard: arrows move by a day or a week, Home/End to the week's ends, Page Up/Down by a month,
 * Enter or Space marks or clears a day, with Shift the period from the last day marked. Marked days
 * are pressed buttons, struck through and named "not available", so colour is never the only sign.
 */
export function UnavailabilityCalendar({ periods, today, onChange, readOnly }: Props) {
  const t = useTranslations('builder.calendar');
  const locale = useLocale();
  const keysId = useId();
  const twoMonths = useTwoMonths();
  const [view, setView] = useState<Month>(() => monthOf(today));
  const [focused, setFocused] = useState(today);
  const [anchor, setAnchor] = useState<string | null>(null);
  const moveFocus = useRef(false);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const weekStart = weekStartFor(locale);
  const months = twoMonths ? [view, shiftMonth(view, 1)] : [view];
  const firstMonth = monthKey(view);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    buttons.current.get(focused)?.focus();
  }, [focused, view]);

  const dayLabel = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const monthHeading = monthLabel(locale);
  const weekdayLong = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  const rangeLabel = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const describe = (period: DatePeriod) =>
    plainDates(
      period.start === period.end
        ? rangeLabel.format(utcDate(period.start))
        : rangeLabel.formatRange(utcDate(period.start), utcDate(period.end)),
    );

  function goTo(day: string) {
    const lastShown = monthKey(months.at(-1)!);
    if (day.slice(0, 7) < firstMonth) setView(monthOf(day));
    else if (day.slice(0, 7) > lastShown) setView(shiftMonth(monthOf(day), -(months.length - 1)));
    moveFocus.current = true;
    setFocused(day);
  }

  function mark(day: string, withShift: boolean) {
    if (readOnly || day < today) return;
    onChange(withShift && anchor ? toggleRange(periods, anchor, day) : toggleDay(periods, day));
    setAnchor(day);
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
      mark(day, event.shiftKey);
    }
  }

  const header = monthGrid(view.year, view.month, weekStart)[0]!;

  return (
    <div className="flex flex-col gap-4">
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
        <IconButton label={t('next')} onClick={() => setView(shiftMonth(view, 1))}>
          <span aria-hidden="true">→</span>
        </IconButton>
      </div>
      {/* Side by side only where each month has room for its days; in the narrow column at 1024 one under the other. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] items-start gap-6">
        {months.map((month) => {
          const captionId = `${keysId}-${monthKey(month)}`;
          return (
            <table
              key={monthKey(month)}
              role="grid"
              aria-labelledby={captionId}
              className="w-full table-fixed border-separate border-spacing-1 max-sm:border-spacing-x-0 max-sm:border-spacing-y-1"
            >
              <caption id={captionId} className="pb-2 text-left text-lg font-bold capitalize">
                {monthHeading.format(utcDate(`${monthKey(month)}-01`))}
              </caption>
              <thead>
                <tr>
                  {header.map(({ date }) => (
                    <th key={date} scope="col" className="pb-1 text-xs font-bold uppercase">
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
                      const past = date < today;
                      const off = isUnavailable(periods, date);
                      const label = `${dayLabel.format(utcDate(date))}${off ? `, ${t('unavailable')}` : ''}${past ? `, ${t('past')}` : ''}`;
                      return (
                        <td key={date} role="gridcell" className="p-0">
                          <button
                            ref={(element) => {
                              if (element) buttons.current.set(date, element);
                              else buttons.current.delete(date);
                            }}
                            type="button"
                            tabIndex={date === focused ? 0 : -1}
                            aria-label={label}
                            aria-pressed={off}
                            aria-disabled={past || readOnly || undefined}
                            aria-describedby={keysId}
                            onClick={(event: MouseEvent<HTMLButtonElement>) => mark(date, event.shiftKey)}
                            onKeyDown={(event) => onKeyDown(event, date)}
                            onFocus={() => setFocused(date)}
                            className={`ease-yoyo grid aspect-square min-h-10 w-full place-items-center rounded-full border text-sm font-bold tabular-nums transition-[transform,background-color] duration-150 max-sm:min-h-11 ${
                              past
                                ? 'text-ink/60 cursor-default border-transparent'
                                : off
                                  ? 'bg-ink/10 border-ink line-through decoration-2 hover:-translate-y-0.5 active:scale-[0.96]'
                                  : 'border-ink/30 hover:border-ink hover:-translate-y-0.5 active:scale-[0.96]'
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
      {periods.length === 0 ? (
        <p className="text-sm">{t('none')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p id={`${keysId}-list`} className="type-label">
            {t('list')}
          </p>
          <ul aria-labelledby={`${keysId}-list`} className="flex flex-wrap gap-2">
            {periods.map((period) => (
              <li
                key={period.start}
                className="border-ink bg-mist rounded-pill inline-flex items-center gap-1 border py-1 pr-1 pl-3 text-sm font-bold"
              >
                {describe(period)}
                {!readOnly && (
                  <button
                    type="button"
                    aria-label={t('remove', { period: describe(period) })}
                    onClick={() => onChange(periods.filter((other) => other !== period))}
                    className="ease-yoyo hover:bg-ink/[0.06] grid size-8 place-items-center rounded-full transition-transform duration-150 active:scale-[0.96] max-sm:-my-1 max-sm:size-11"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5">
                      <path
                        d="m7 7 10 10M17 7 7 17"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.25"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
