/**
 * The answer of `call`, or a `TimeoutError` after `ms`. The limit is kept here, beside the call, and not only
 * by its signal: Next's fetch wraps a `Request` once more and the abort signal can be garbage-collected with
 * it, so a request to a hanging API never ended and the home gave no first byte in 40 s.
 * `own` is the caller's signal, which ends the call as well (by hand: `AbortSignal.any` came with Safari 17.4,
 * and the site still serves 16.4).
 */
export async function inTime<T>(
  ms: number,
  call: (signal: AbortSignal) => Promise<T>,
  own?: AbortSignal | null,
): Promise<T> {
  const controller = new AbortController();
  const follow = () => controller.abort(own?.reason);
  if (own?.aborted) follow();
  else own?.addEventListener('abort', follow, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new DOMException(`No answer in ${ms} ms`, 'TimeoutError');
      controller.abort(error);
      reject(error);
    }, ms);
  });
  try {
    return await Promise.race([call(controller.signal), limit]);
  } finally {
    clearTimeout(timer);
  }
}
