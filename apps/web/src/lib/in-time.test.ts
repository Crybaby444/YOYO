import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inTime } from './in-time';

describe('inTime', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('gives the answer that came in time', async () => {
    await expect(inTime(1000, async () => 'answer')).resolves.toBe('answer');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends at the limit even when the call never hears the signal', async () => {
    const waited = inTime(1000, () => new Promise(() => {})).catch((error: Error) => error.name);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(waited).resolves.toBe('TimeoutError');
  });

  it('tells the call to stop at the limit', async () => {
    let signal: AbortSignal | undefined;
    const waited = inTime(1000, (given) => {
      signal = given;
      return new Promise(() => {});
    }).catch(() => {});
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await waited;
    expect(signal?.aborted).toBe(true);
  });
});
