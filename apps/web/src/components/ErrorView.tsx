'use client';

import { useTransition, type ReactNode } from 'react';
import { displayFit } from '@/lib/display-fit';
import { Spinner } from './ui/Spinner';

type ErrorViewProps = {
  title: string;
  body: string;
  retryLabel: string;
  onRetry: () => void;
  /** The "back to home" link; callers pass a locale-aware one when they can. */
  backLink: ReactNode;
};

/** Yoyo-styled "something broke" screen, shared by the localized and the global error boundaries. */
export function ErrorView({ title, body, retryLabel, onRetry, backLink }: ErrorViewProps) {
  // Busy until the server has answered: seconds, while the API hangs.
  const [asking, ask] = useTransition();
  return (
    <main className="page @container flex min-h-dvh flex-col items-center justify-center gap-6 py-16 text-center">
      <p
        aria-hidden="true"
        style={displayFit('500', { min: '3rem', max: '10rem' })}
        className="font-display text-display-fit leading-[0.8] font-black"
      >
        500
      </p>
      <h1 className="type-title [overflow-wrap:anywhere] hyphens-auto">{title}</h1>
      <p className="max-w-lead leading-relaxed">{body}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => ask(onRetry)}
          disabled={asking}
          aria-busy={asking || undefined}
          className="rounded-pill border-cta bg-cta text-cta-fg ease-yoyo inline-flex min-h-11 items-center gap-2 border px-5 text-sm font-bold tracking-[0.03em] uppercase transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-55 sm:min-h-10"
        >
          {asking && <Spinner />}
          {retryLabel}
        </button>
        {backLink}
      </div>
    </main>
  );
}

/** Ghost-button classes for a plain link (used where the locale-aware Link is unavailable). */
export const GHOST_LINK_CLASSES =
  'inline-flex min-h-11 sm:min-h-10 items-center rounded-pill border border-ink bg-surface px-5 text-sm font-bold tracking-[0.03em] text-ink uppercase transition-transform duration-150 ease-yoyo hover:-translate-y-0.5 active:scale-[0.96]';
