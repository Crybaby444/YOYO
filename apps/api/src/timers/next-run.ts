const HOUR = 3_600_000;

/** The next hourly run after `now`: every caller of the timers aims at minute 0 of the clock. */
export function nextHourlyRun(now: Date): Date {
  return new Date((Math.floor(now.getTime() / HOUR) + 1) * HOUR);
}
