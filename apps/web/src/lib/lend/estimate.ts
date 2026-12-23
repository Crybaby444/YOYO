/**
 * The home's lend calculator (owner 2026-12-11): what a thing could bring its owner.
 *
 * The visitor sets a price a day (it starts at €30, the example camera listing's own price in
 * apps/api/src/demo/demo-data.ts: an example, never an "average" or "typical" price) and taps, on a month's
 * calendar, the days the thing would be out (owner, 2026-12-15: a calendar instead of four named paces).
 * The month is a model month, not a date: 30 days (a month's average length, rounded) starting on a Monday, so
 * every weekend is a whole Saturday and Sunday and the page never depends on today's date. A year is the
 * month × 12 ("at this pace"). The owner keeps the whole rent: the service fee is the renter's.
 */

export const PRICE = { min: 1, max: 500, step: 1 } as const;

/** The model month: 30 days, day 1 a Monday (weekday 0), so Saturdays are 6, 13, 20, 27 and Sundays 7, 14, 21, 28. */
export const MONTH = { days: 30, firstWeekday: 0 } as const;

/** Every day of the model month, 1 to 30. */
export const MONTH_DAYS: readonly number[] = Array.from({ length: MONTH.days }, (_, i) => i + 1);

/** The weekday of a day of the model month: 0 Monday … 6 Sunday. */
export const weekdayOf = (day: number): number => (MONTH.firstWeekday + day - 1) % 7;

/**
 * What the calculator shows first: €30 a day, out two weekends (the first and the third: 6–7 and 20–21),
 * €30 × 4 = €120 a month. Never an empty result on arrival.
 */
export const START = { price: 30, days: [6, 7, 20, 21] } as const satisfies {
  price: number;
  days: readonly number[];
};

/** Is this a day of the model month? */
const inMonth = (day: number) => Number.isInteger(day) && day >= 1 && day <= MONTH.days;

/** The chosen days with one day turned over: chosen → not, not → chosen. Always sorted, never outside the month. */
export function toggleDay(chosen: readonly number[], day: number): number[] {
  if (!inMonth(day)) return [...chosen];
  const next = chosen.includes(day) ? chosen.filter((d) => d !== day) : [...chosen, day];
  return next.sort((a, b) => a - b);
}

/**
 * The chosen days after a drag from one day to another: every day between them (both ends included, in either
 * direction) is set to `choose`, the rest stays as it was before the drag began.
 */
export function paintDays(before: readonly number[], from: number, to: number, choose: boolean): number[] {
  const low = Math.max(1, Math.min(from, to));
  const high = Math.min(MONTH.days, Math.max(from, to));
  const set = new Set(before.filter(inMonth));
  for (let day = low; day <= high; day++) {
    if (choose) set.add(day);
    else set.delete(day);
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * Where the arrow keys take the focus on the month's grid: a day left or right, a week up or down, the start or
 * the end of the week with Home and End. It stays on the month's days (no wrap past the first or the last).
 */
export function moveDay(day: number, key: string): number {
  const to =
    key === 'ArrowLeft'
      ? day - 1
      : key === 'ArrowRight'
        ? day + 1
        : key === 'ArrowUp'
          ? day - 7
          : key === 'ArrowDown'
            ? day + 7
            : key === 'Home'
              ? day - weekdayOf(day)
              : key === 'End'
                ? day + (6 - weekdayOf(day))
                : day;
  return Math.min(MONTH.days, Math.max(1, to));
}

/** Whole euros a month and a year for a day price and the number of days a month the thing is out. */
export function estimate(price: number, days: number): { month: number; year: number } {
  const month = price * days;
  return { month, year: month * 12 };
}

/** A day price kept inside the limits, in whole euros. */
export function clampPrice(price: number): number {
  return Math.min(PRICE.max, Math.max(PRICE.min, Math.round(price)));
}

/**
 * What a typed price field ends as when it is left: its digits, kept inside the limits; with no digits at all
 * (empty, or only letters) the last good price stays.
 */
export function settlePrice(typed: string, last: number): number {
  const digits = typed.replace(/\D/g, '');
  return digits ? clampPrice(Number(digits)) : clampPrice(last);
}

/** A typed price while it is being typed: a number only when it is already a whole price inside the limits. */
export function typedPrice(typed: string): number | null {
  if (!/^\s*\d+\s*$/.test(typed)) return null;
  const value = Number(typed);
  return value >= PRICE.min && value <= PRICE.max ? value : null;
}
