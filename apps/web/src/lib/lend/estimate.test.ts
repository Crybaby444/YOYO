import { describe, expect, it } from 'vitest';
import {
  MONTH,
  MONTH_DAYS,
  PRICE,
  START,
  clampPrice,
  estimate,
  moveDay,
  paintDays,
  settlePrice,
  toggleDay,
  typedPrice,
  weekdayOf,
} from './estimate';

describe('the lend estimate', () => {
  it('starts at €30 a day out two weekends: €30 × 4 days = €120 a month, €1,440 a year', () => {
    expect(START.price).toBe(30);
    expect(START.days).toEqual([6, 7, 20, 21]);
    expect(START.days.map(weekdayOf)).toEqual([5, 6, 5, 6]);
    expect(estimate(START.price, START.days.length)).toEqual({ month: 120, year: 1440 });
  });

  it('a year is the month × 12, and no day is no rent', () => {
    expect(estimate(6, 8)).toEqual({ month: 48, year: 576 });
    expect(estimate(30, 0)).toEqual({ month: 0, year: 0 });
  });

  it('keeps the largest month at €15,000 (€500 for all 30 days)', () => {
    expect(estimate(PRICE.max, MONTH.days)).toEqual({ month: 15000, year: 180000 });
  });

  it('the model month: 30 days from a Monday, so every weekend is a whole Saturday and Sunday', () => {
    expect(MONTH_DAYS).toHaveLength(30);
    expect(MONTH_DAYS[0]).toBe(1);
    expect(MONTH_DAYS.at(-1)).toBe(30);
    expect(weekdayOf(1)).toBe(0);
    expect(weekdayOf(7)).toBe(6);
    expect(weekdayOf(8)).toBe(0);
    expect(weekdayOf(30)).toBe(1);
    expect(MONTH_DAYS.filter((day) => weekdayOf(day) >= 5)).toEqual([6, 7, 13, 14, 20, 21, 27, 28]);
  });
});

describe('choosing the days', () => {
  it('a tap turns one day over and keeps the days in order', () => {
    expect(toggleDay([6, 7], 13)).toEqual([6, 7, 13]);
    expect(toggleDay([6, 7, 13], 7)).toEqual([6, 13]);
    expect(toggleDay([], 30)).toEqual([30]);
    expect(toggleDay([20], 1)).toEqual([1, 20]);
  });

  it('a tap twice is no change, and the count follows each tap', () => {
    let days: number[] = [...START.days];
    days = toggleDay(days, 13);
    expect(days).toHaveLength(5);
    days = toggleDay(days, 13);
    expect(days).toEqual([...START.days]);
  });

  it('never takes a day outside the month', () => {
    expect(toggleDay([6], 0)).toEqual([6]);
    expect(toggleDay([6], 31)).toEqual([6]);
    expect(toggleDay([6], 2.5)).toEqual([6]);
  });

  it('a drag sets every day between its two ends, in either direction, the way the first day went', () => {
    expect(paintDays([6, 7], 1, 5, true)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(paintDays([6, 7], 5, 1, true)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(paintDays([6, 7, 20, 21], 7, 20, false)).toEqual([6, 21]);
    // Dragging back shrinks the range to what was there before the drag.
    expect(paintDays([6, 7], 1, 1, true)).toEqual([1, 6, 7]);
    expect(paintDays([1, 2, 3], 10, 40, true)).toEqual([1, 2, 3, ...MONTH_DAYS.slice(9)]);
  });

  it('the arrow keys move a day or a week and stay inside the month; Home and End go to the week’s ends', () => {
    expect(moveDay(6, 'ArrowRight')).toBe(7);
    expect(moveDay(6, 'ArrowLeft')).toBe(5);
    expect(moveDay(6, 'ArrowDown')).toBe(13);
    expect(moveDay(13, 'ArrowUp')).toBe(6);
    expect(moveDay(1, 'ArrowLeft')).toBe(1);
    expect(moveDay(3, 'ArrowUp')).toBe(1);
    expect(moveDay(30, 'ArrowRight')).toBe(30);
    expect(moveDay(27, 'ArrowDown')).toBe(30);
    expect(moveDay(10, 'Home')).toBe(8);
    expect(moveDay(10, 'End')).toBe(14);
    expect(moveDay(29, 'End')).toBe(30);
    expect(moveDay(10, 'a')).toBe(10);
  });
});

describe('the price a day', () => {
  it('starts inside the price limits', () => {
    expect(clampPrice(START.price)).toBe(START.price);
  });

  it('keeps a price inside €1–500 in whole euros', () => {
    expect(clampPrice(0)).toBe(1);
    expect(clampPrice(-4)).toBe(1);
    expect(clampPrice(900)).toBe(500);
    expect(clampPrice(12.6)).toBe(13);
  });

  it('settles a typed price when the field is left: digits clamped, nothing usable keeps the last price', () => {
    expect(settlePrice('', 30)).toBe(30);
    expect(settlePrice('abc', 17)).toBe(17);
    expect(settlePrice('0', 30)).toBe(1);
    expect(settlePrice('900', 30)).toBe(500);
    expect(settlePrice('€25', 30)).toBe(25);
    expect(settlePrice(' 7 ', 30)).toBe(7);
  });

  it('takes a price while typing only when it is already whole and inside the limits', () => {
    expect(typedPrice('25')).toBe(25);
    expect(typedPrice('')).toBeNull();
    expect(typedPrice('0')).toBeNull();
    expect(typedPrice('900')).toBeNull();
    expect(typedPrice('2a')).toBeNull();
    expect(typedPrice('2.5')).toBeNull();
  });
});
