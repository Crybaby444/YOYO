import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/country/server', () => ({ currentCountry: async () => 'LV' }));

/** The visit being served: Next gives one headers object per request, both times it draws the page. */
let visit = new Headers();
vi.mock('next/headers', () => ({ headers: async () => visit }));

const freshApi = () => vi.importActual<typeof import('./server-api')>('./server-api');

describe('the API is away (server requests)', () => {
  beforeEach(() => {
    visit = new Headers();
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('gives up on a hanging API in 6 s, even when the abort signal is lost on the way', async () => {
    // Next wraps a Request once more and the signal can be collected with it: a fetch that never ends.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    const { loadItem } = await freshApi();
    let answer: unknown;
    void loadItem('abc').then((loaded) => (answer = loaded));
    await vi.advanceTimersByTimeAsync(5900);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(100);
    expect(answer).toEqual({ ok: false, status: 0 });
  });

  it('waits for a database that needs 5 s to wake up, for the categories as well', async () => {
    const bodyOf = (address: string) =>
      address.endsWith('/categories') ? { categories: [] } : { item: { id: 'abc' } };
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (address: string) =>
          new Promise((answer) => setTimeout(() => answer(Response.json(bodyOf(address))), 5000)),
      ),
    );
    const { loadCategories, loadItem } = await freshApi();
    const both = Promise.all([loadCategories(), loadItem('abc')]);
    await vi.advanceTimersByTimeAsync(5000);
    await expect(both).resolves.toEqual([
      { ok: true, data: [] },
      { ok: true, data: { id: 'abc' } },
    ]);
  });

  it('hands fetch an address and the signal itself, not a Request that hides the signal', async () => {
    const fetch = vi.fn((...args: [unknown, RequestInit?]) => {
      void args;
      return Promise.resolve(Response.json({ item: { id: 'abc' } }));
    });
    vi.stubGlobal('fetch', fetch);
    const { loadItem } = await freshApi();
    await expect(loadItem('abc')).resolves.toEqual({ ok: true, data: { id: 'abc' } });
    const [address, init] = fetch.mock.calls[0]!;
    expect(address).toMatch(/\/api\/v1\/catalog\/listings\/abc$/);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  /** Asks for an item, gets no answer, and comes back at the moment the site gives up. */
  async function timeOut(loadItem: (id: string) => Promise<unknown>) {
    let over = false;
    void loadItem('abc').then(() => (over = true));
    while (!over) await vi.advanceTimersByTimeAsync(100);
  }

  it('waits once per request: Next draws a failed page a second time', async () => {
    const fetch = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetch);
    const { loadItem } = await freshApi();
    await timeOut(loadItem);
    await expect(loadItem('abc')).resolves.toEqual({ ok: false, status: 0 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('asks the API again for a visitor who comes 0.5 s after somebody else got no answer', async () => {
    const fetch = vi.fn((): Promise<Response> => new Promise(() => {}));
    vi.stubGlobal('fetch', fetch);
    const { loadItem } = await freshApi();
    await timeOut(loadItem);
    await vi.advanceTimersByTimeAsync(500);

    fetch.mockImplementation(async () => Response.json({ item: { id: 'abc' } }));
    visit = new Headers();
    await expect(loadItem('abc')).resolves.toEqual({ ok: true, data: { id: 'abc' } });
  });

  it('keeps the status of an API that answers with an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}, { status: 500 })),
    );
    const { loadItem } = await freshApi();
    await expect(loadItem('abc')).resolves.toEqual({ ok: false, status: 500 });
  });
});

describe('isAway', () => {
  it('is no answer or a server error, never the API saying no', async () => {
    const { isAway } = await freshApi();
    expect([0, 500, 502, 503].map((status) => isAway({ ok: false, status }))).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect([400, 404, 410].map((status) => isAway({ ok: false, status }))).toEqual([false, false, false]);
    expect(isAway({ ok: true, data: 1 })).toBe(false);
  });
});
