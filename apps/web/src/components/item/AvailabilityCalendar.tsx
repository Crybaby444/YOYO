'use client';

import type { DatePeriod } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { isBlockedDay } from '@/lib/catalog/range';
import { dateLocale } from '@/lib/deals/dates';
import {
  addDays,
  monthGrid,
  monthKey,
  monthOf,
  shiftMonth,
  utcDate,
  weekdayName,
  weekStartFor,
  type Month,
} from '@/lib/listings/calendar';
import { monthLabel } from '@/lib/month-label';

/**
 * The item's Availability section: one month at a time, read-only, from the data the page
 * already has (`blocked`: other people's bookings and the days the owner closed). Taken days are struck
 * through and named "taken", so colour is never the only sign; the days are picked in the booking box.
 */
export function AvailabilityCalendar({
  blocked,
  today,
  maxAdvanceDays,
}: {
  blocked: DatePeriod[];
  /** `YYYY-MM-DD` where the item is. */
  today: string;
  /** How far ahead a rental may start: later days are "too far". */
  maxAdvanceDays: number;
}) {
  const t = useTranslations('rangeCalendar');
  const ta = useTranslations('item.availability');
  const locale = useLocale();
  const captionId = useId();
  const [view, setView] = useState<Month>(() => monthOf(today));
  const lastDay = addDays(today, maxAdvanceDays);
  const weekStart = weekStartFor(locale);
  const weeks = monthGrid(view.year, view.month, weekStart);
  const dayLabel = new Intl.DateTimeFormat(dateLocale(locale), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const weekdayLong = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  const shown = monthKey(view);

  return (
    <div className="flex max-w-md flex-col gap-3" data-availability="">
      <div className="flex items-center justify-between gap-3">
        <IconButton
          label={t('previous')}
          onClick={() => setView(shiftMonth(view, -1))}
          disabled={shown <= today.slice(0, 7)}
        >
          <span aria-hidden="true">←</span>
        </IconButton>
        <p
          id={captionId}
          aria-live="polite"
          className="font-display m-0 text-2xl leading-none font-black uppercase"
        >
          {monthLabel(locale).format(utcDate(`${shown}-01`))}
        </p>
        <IconButton
          label={t('next')}
          onClick={() => setView(shiftMonth(view, 1))}
          disabled={shown >= lastDay.slice(0, 7)}
        >
          <span aria-hidden="true">→</span>
        </IconButton>
      </div>
      <table aria-labelledby={captionId} className="w-full table-fixed border-separate border-spacing-y-1">
        <thead>
          <tr>
            {weeks[0]!.map(({ date }) => (
              <th key={date} scope="col" className="pb-1 text-xs font-bold uppercase">
                <abbr title={weekdayLong.format(utcDate(date))} className="no-underline">
                  {weekdayName(locale, date)}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]!.date}>
              {week.map(({ date, inMonth }) => {
                if (!inMonth) return <td key={date} />;
                const taken = isBlockedDay(blocked, date);
                const state = taken
                  ? t('taken')
                  : date < today
                    ? t('past')
                    : date > lastDay
                      ? t('tooFar')
                      : ta('free');
                const quiet = taken || date < today || date > lastDay;
                return (
                  <td
                    key={date}
                    aria-label={`${dayLabel.format(utcDate(date))}, ${state}`}
                    data-taken={taken || undefined}
                    className={`p-0 text-center text-sm font-bold tabular-nums ${
                      taken ? 'text-ink/60 line-through decoration-2' : quiet ? 'text-ink/60' : ''
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mx-auto grid aspect-square min-h-9 w-full max-w-10 place-items-center rounded-full ${
                        date === today ? 'outline-accent outline-2 outline-dashed' : ''
                      }`}
                    >
                      {Number(date.slice(8, 10))}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
