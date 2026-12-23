import { inTime } from '@/lib/in-time';

type Fetch = typeof globalThis.fetch;

/** How long the browser waits for an answer: the site's proxy would hold a hanging API's request for minutes. */
export const BROWSER_LIMIT_MS = 15_000;

function limited(input: RequestInfo | URL, init?: RequestInit): boolean {
  const request = input instanceof Request ? input : null;
  const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
  if (method === 'GET') return true;
  const path = new URL(request?.url ?? String(input), 'http://relative.invalid').pathname;
  return path.startsWith('/api/v1/auth/');
}

/**
 * A `fetch` that gives up on reads and on the sign-in steps after BROWSER_LIMIT_MS, so a screen says that
 * something broke instead of waiting on. Every other write (a deal, a payment, an upload) keeps its
 * own time: cutting one in the middle would leave its outcome unknown.
 */
export function withTimeLimit(base: Fetch): Fetch {
  return (input, init) => {
    if (!limited(input, init)) return base(input, init);
    const own = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    return inTime(BROWSER_LIMIT_MS, (signal) => base(input, { ...init, signal }), own);
  };
}
