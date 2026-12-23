import type { ReactNode } from 'react';

/**
 * A short "it worked" beside the control it answers (success is said in place, not as a toast):
 * an ink tick and the words. The caller puts it in a live region (`role="status"`) so it is announced.
 */
export function SavedTick({ children }: { children: ReactNode }) {
  return (
    <span className="animate-step-in text-ink inline-flex items-start gap-1.5 leading-snug">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="mt-px size-4 shrink-0 fill-none stroke-current [stroke-width:2.4] [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      <span>{children}</span>
    </span>
  );
}
