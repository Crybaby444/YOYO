import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BROWSER_LIMIT_MS, withTimeLimit } from './time-limit';

const never = () => vi.fn((): Promise<Response> => new Promise(() => {}));

/** The name of the error a request ended with, or "waiting" when it is still open after the limit. */
async function afterLimit(request: Promise<Response>): Promise<string> {
  let state = 'waiting';
  request.then(
    () => (state = 'answered'),
    (error: Error) => (state = error.name),
  );
  await vi.advanceTimersByTimeAsync(BROWSER_LIMIT_MS);
  return state;
}

describe('withTimeLimit', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ends a read that gets no answer', async () => {
    expect(await afterLimit(withTimeLimit(never())(new Request('http://site.test/api/v1/me')))).toBe(
      'TimeoutError',
    );
  });

  it('ends a sign-in step that gets no answer', async () => {
    const post = new Request('http://site.test/api/v1/auth/email-code', { method: 'POST', body: '{}' });
    expect(await afterLimit(withTimeLimit(never())(post))).toBe('TimeoutError');
    expect(await afterLimit(withTimeLimit(never())('/api/v1/auth/refresh', { method: 'POST' }))).toBe(
      'TimeoutError',
    );
  });

  it('leaves every other write alone: a deal or a payment must not be cut in the middle', async () => {
    const post = new Request('http://site.test/api/v1/bookings', { method: 'POST', body: '{}' });
    const base = never();
    expect(await afterLimit(withTimeLimit(base)(post))).toBe('waiting');
    expect(base).toHaveBeenCalledWith(post, undefined);
  });

  it('still ends when the screen that asked is closed', async () => {
    const screen = new AbortController();
    let given: AbortSignal | null | undefined;
    const base = vi.fn((_: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      given = init?.signal;
      return new Promise(() => {});
    });
    void withTimeLimit(base)(new Request('http://site.test/api/v1/me', { signal: screen.signal })).catch(
      () => {},
    );
    screen.abort();
    expect(given?.aborted).toBe(true);
  });

  it('works in a browser without AbortSignal.any (Safari 16.4 to 17.3, which Next still supports)', async () => {
    vi.stubGlobal(
      'AbortSignal',
      Object.assign(() => {}, { timeout: AbortSignal.timeout, any: undefined }),
    );
    const answer = new Response('{}');
    await expect(
      withTimeLimit(vi.fn(async () => answer))(new Request('http://site.test/api/v1/me')),
    ).resolves.toBe(answer);
  });

  it('does not start a request for a screen that is closed already', async () => {
    let given: AbortSignal | null | undefined;
    const base = vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => {
      given = init?.signal;
      return new Response('{}');
    });
    await withTimeLimit(base)('/api/v1/me', { signal: AbortSignal.abort() });
    expect(given?.aborted).toBe(true);
  });
});
