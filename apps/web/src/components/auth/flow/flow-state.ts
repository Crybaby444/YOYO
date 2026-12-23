/**
 * What the email-code steps need across a reload, in this tab only (sessionStorage): the address, when
 * its code was sent (for the resend countdown), the sign-up ticket of step 3 (single use, 30 minutes) and the
 * first name for the welcome of step 4. Never the code itself. Cleared once the flow is over.
 */
export type FlowState = {
  email: string;
  /** Epoch milliseconds of the last code sent. */
  sentAt: number;
  ticket?: string;
  ticketExpiresAt?: string | null;
  firstName?: string;
};

const KEY = 'yoyo:sign-in';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null; // storage switched off: the flow still works, it just does not survive a reload
  }
}

/** Read once per stored text, so useSyncExternalStore gets the same object until something changes. */
let cache: { raw: string | null; value: FlowState | null } | null = null;
const listeners = new Set<() => void>();

export function subscribeFlow(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The stored state, the same object while it is unchanged (a snapshot for useSyncExternalStore). */
export function flowSnapshot(): FlowState | null {
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(KEY) ?? null;
  } catch {
    raw = null;
  }
  if (cache?.raw !== raw) cache = { raw, value: readFlow() };
  return cache.value;
}

function changed(): void {
  for (const listener of listeners) listener();
}

export function readFlow(): FlowState | null {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<FlowState>;
    return typeof value.email === 'string' && typeof value.sentAt === 'number' ? (value as FlowState) : null;
  } catch {
    return null;
  }
}

export function writeFlow(value: FlowState): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(value));
  } catch {
    // full or switched off: see storage()
  }
  changed();
}

export function clearFlow(): void {
  try {
    storage()?.removeItem(KEY);
  } catch {
    // see storage()
  }
  changed();
}
