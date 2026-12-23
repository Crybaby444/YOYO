import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimersService, type TimersRun } from './timers.service';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const idle: TimersRun = {
  fired: 0,
  failed: 0,
  offersExpired: 0,
  moneyJobs: 0,
  keysForgotten: 0,
  reminders: 0,
  more: false,
};

/** The service with nothing behind it but its env: `runDue` is replaced in each test. */
function service(env: string, errorLog = {}): TimersService {
  const none = {} as never;
  return new TimersService(
    errorLog as never,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    { now: () => new Date() } as never,
    { NODE_ENV: env } as never,
  );
}

describe('TimersService while the server is awake', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs at start and then on every full hour of the clock, never two runs at once', async () => {
    vi.setSystemTime(new Date('2026-12-22T10:57:30Z'));
    const timers = service('production');
    let finish: (run: TimersRun) => void = () => {};
    const at: string[] = [];
    const runDue = vi.spyOn(timers, 'runDue').mockImplementation(() => {
      at.push(new Date().toISOString().slice(11, 19));
      return new Promise((resolve) => (finish = resolve));
    });
    timers.onApplicationBootstrap();
    expect(at).toEqual(['10:57:30']);
    await vi.advanceTimersByTimeAsync(3 * MINUTE); // 11:00:30, and the start-up run is still going
    expect(runDue).toHaveBeenCalledTimes(1);
    finish(idle);
    await vi.advanceTimersByTimeAsync(59 * MINUTE); // 11:59:30
    expect(runDue).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MINUTE);
    finish(idle);
    await vi.advanceTimersByTimeAsync(HOUR);
    finish(idle);
    expect(at).toEqual(['10:57:30', '12:00:00', '13:00:00']);
    timers.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(3 * HOUR);
    expect(runDue).toHaveBeenCalledTimes(3);
  });

  it('woken a moment before the hour, waits for it: a deadline at midnight must not wait an hour more', async () => {
    vi.setSystemTime(new Date('2026-12-22T21:30:00Z'));
    const timers = service('production');
    const runDue = vi.spyOn(timers, 'runDue').mockResolvedValue(idle);
    timers.onApplicationBootstrap();
    vi.setSystemTime(new Date('2026-12-22T21:29:59.500Z')); // the clock was set back half a second
    await vi.advanceTimersByTimeAsync(30 * MINUTE); // 21:59:59.500
    expect(runDue).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(runDue).toHaveBeenCalledTimes(2);
    timers.onApplicationShutdown();
  });

  it('keeps going after a run that failed', async () => {
    const timers = service('production');
    const runDue = vi
      .spyOn(timers, 'runDue')
      .mockRejectedValueOnce(new Error('database away'))
      .mockResolvedValue(idle);
    timers.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(runDue).toHaveBeenCalledTimes(2);
    timers.onApplicationShutdown();
  });

  it('stops waiting for a run that never ends, keeps the error, and runs the next hour', async () => {
    vi.setSystemTime(new Date('2026-12-22T11:00:00Z'));
    const record = vi.fn(async (_error: unknown, _method: string, _path: string) => {});
    const timers = service('production', { record });
    let fail: (error: Error) => void = () => {};
    const runDue = vi
      .spyOn(timers, 'runDue')
      .mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)))
      .mockResolvedValue(idle);
    timers.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    expect(record).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0]).toMatchObject([
      { message: expect.stringContaining('start-up run') },
      'JOB',
      'timers',
    ]);
    await vi.advanceTimersByTimeAsync(54 * MINUTE); // 12:00
    expect(runDue).toHaveBeenCalledTimes(2);
    fail(new Error('the silent connection ended after all')); // must not be an unhandled rejection
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(runDue).toHaveBeenCalledTimes(3);
    expect(record).toHaveBeenCalledTimes(1);
    timers.onApplicationShutdown();
  });

  it('an old run that ends late does not let two later ones overlap', async () => {
    vi.setSystemTime(new Date('2026-12-22T11:00:00Z'));
    const timers = service('production', { record: async () => {} });
    const finish: ((run: TimersRun) => void)[] = [];
    const runDue = vi
      .spyOn(timers, 'runDue')
      .mockImplementation(() => new Promise((resolve) => finish.push(resolve)));
    timers.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(HOUR); // 12:00: the first was given up at 11:05, the second has begun
    expect(runDue).toHaveBeenCalledTimes(2);
    finish[0]!(idle);
    await vi.advanceTimersByTimeAsync(MINUTE);
    void timers.tick('scheduled'); // the second is still going
    expect(runDue).toHaveBeenCalledTimes(2);
    finish[1]!(idle);
    timers.onApplicationShutdown();
  });

  it('does nothing by itself in tests', async () => {
    const timers = service('test');
    const runDue = vi.spyOn(timers, 'runDue').mockResolvedValue(idle);
    timers.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(3 * HOUR);
    expect(runDue).not.toHaveBeenCalled();
  });
});
