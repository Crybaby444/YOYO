'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, type ReactNode } from 'react';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { Wordmark } from '@/components/ui/Wordmark';
import { Link } from '@/i18n/navigation';
import { displayFit } from '@/lib/display-fit';
import { safeNext } from '@/lib/session/safe-next';

import { useKeyboardRoom } from './use-keyboard-room';
import { FLOW_STEPS, type FlowStep } from './steps';

/**
 * "1 Email · 2 Code · 3 About you · 4 ID": where you are and what is left. Done steps carry a tick,
 * the current one is filled with the accent, the rest are quiet. On a phone one line above the title, only the
 * current step named; on a computer a ruled list beside the form, each step with one line of what
 * happens there, so the person sees the whole way before typing anything.
 */
export function FlowStepper({ current }: { current: FlowStep }) {
  const t = useTranslations('auth.flow.steps');
  const at = FLOW_STEPS.indexOf(current);
  return (
    <nav aria-label={t('label')} className="w-full">
      <ol className="flex items-center gap-1.5 sm:justify-center sm:gap-2 lg:flex-col lg:items-stretch lg:gap-0">
        {FLOW_STEPS.map((step, i) => {
          const state = i < at ? 'done' : i === at ? 'current' : 'next';
          return (
            <li
              key={step}
              className="lg:border-ink/15 flex min-w-0 items-center gap-1.5 sm:gap-2 lg:items-start lg:gap-0 lg:border-t lg:py-4 lg:first:border-t-0 lg:first:pt-0"
              data-step={step}
              data-state={state}
            >
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className={`h-px w-3 sm:w-6 lg:hidden ${i <= at ? 'bg-ink' : 'bg-ink/20'}`}
                />
              )}
              <span
                aria-current={state === 'current' ? 'step' : undefined}
                className={`flex items-center gap-1.5 text-xs font-bold tracking-[0.03em] whitespace-nowrap uppercase sm:text-sm lg:grid lg:w-full lg:grid-cols-[1.5rem_minmax(0,1fr)] lg:items-center lg:gap-x-4 lg:gap-y-1 lg:whitespace-normal ${
                  state === 'next' ? 'text-ink/60' : 'text-ink'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-6 shrink-0 place-items-center rounded-full border text-xs tabular-nums ${
                    state === 'current'
                      ? 'border-accent bg-accent text-accent-fg'
                      : state === 'done'
                        ? 'border-ink'
                        : 'border-ink/30'
                  }`}
                >
                  {state === 'done' ? (
                    <svg
                      viewBox="0 0 16 16"
                      className="size-3.5 fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
                    >
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                {/* On a phone only the current step's name shows; the others are their numbers. */}
                <span className={state === 'current' ? '' : 'sr-only sm:not-sr-only'}>{t(step)}</span>
                {/* What happens at this step: computers only, in the column beside the form. */}
                <span
                  className={`hidden text-sm leading-snug font-normal tracking-normal normal-case lg:col-start-2 lg:block ${
                    state === 'current' ? 'text-ink/75' : 'text-ink/60'
                  }`}
                  data-step-hint=""
                >
                  {t(`hint.${step}`)}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

type AuthFrameProps = {
  /** Where ✕ leads: the page the person came from (`next`), or the home. */
  next: string | null;
  step?: FlowStep | undefined;
  /**
   * What stands beside the form instead of the stepper (the password sub-step: the way back to the code). On a
   * phone it sits above the title, as the stepper does.
   */
  aside?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Small links under the form ("Use a password instead"). */
  footer?: ReactNode;
  /** Moves the focus to the title when the step changes, so a screen reader hears the new step. */
  focusKey?: string | undefined;
};

/**
 * The focused frame of the sign-in and sign-up screens: no site header, footer or
 * navigation; a minimal bar with the wordmark (home) on the left, the language and ✕ on the right. On a phone one
 * column on the page's left edge: the stepper, the title, the form. On a computer two columns on the page's grid, read from the left: the
 * step (display title, one line, hairline, form, links) and, behind a hairline, the way through the steps. Both
 * start on one line a little above the optical middle, so the screen is composed, not a strip at the top.
 */
export function AuthFrame({
  next,
  step,
  aside,
  title,
  subtitle,
  children,
  footer,
  focusKey,
}: AuthFrameProps) {
  const t = useTranslations('auth.flow');
  const titleRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const frameRef = useRef<HTMLDivElement>(null);
  useKeyboardRoom(frameRef);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    titleRef.current?.focus();
  }, [focusKey]);

  const side = step ? <FlowStepper current={step} /> : aside;
  return (
    <div ref={frameRef} data-auth-frame="" className="flex min-h-dvh flex-1 flex-col">
      <header className="page flex min-h-16 items-center justify-between gap-4 pt-[env(safe-area-inset-top)]">
        <Link
          href="/"
          aria-label={t('home')}
          className="-ml-1 inline-flex min-h-11 items-center rounded-sm px-1 text-[2rem]"
        >
          <Wordmark />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Link
            href={safeNext(next)}
            aria-label={t('close')}
            data-auth-close=""
            className="border-ink/30 hover:border-ink ease-yoyo grid size-11 place-items-center rounded-full border transition-colors duration-150"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-5 fill-none stroke-current [stroke-width:1.75] [stroke-linecap:round]"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </Link>
        </div>
      </header>
      <div aria-hidden="true" className="bg-ink/15 h-px" />
      <main className="page flex flex-1 justify-center pt-6 pb-10 sm:pt-12 sm:pb-20 lg:items-start lg:pt-[clamp(3rem,12vh,8rem)]">
        <div
          data-auth-grid=""
          className="flex w-full max-w-[30rem] flex-col gap-6 sm:gap-8 lg:grid lg:max-w-[64rem] lg:grid-cols-12 lg:gap-x-8 lg:gap-y-0"
        >
          {side && (
            <div
              data-auth-side=""
              className="lg:border-ink/15 lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:border-l lg:pt-3 lg:pl-8"
            >
              {side}
            </div>
          )}
          <section className="flex flex-col gap-5 sm:gap-7 lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:gap-8">
            <header className="@container flex flex-col gap-3 sm:max-lg:items-center sm:max-lg:text-center">
              <h1
                ref={titleRef}
                tabIndex={-1}
                style={displayFit(title, { min: '1.75rem', max: 'var(--text-display-l)' })}
                className="font-display text-display-fit leading-[0.88] font-black uppercase focus:outline-none"
              >
                {title}
              </h1>
              {subtitle && (
                <p className="text-ink/75 max-w-[26em] text-base leading-relaxed lg:max-w-none">{subtitle}</p>
              )}
            </header>
            <div aria-hidden="true" className="bg-ink/15 h-px" />
            {children}
            {footer && (
              <div className="border-ink/15 flex flex-row flex-wrap items-center gap-x-6 gap-y-1 border-t pt-2 text-sm sm:pt-4 sm:max-lg:flex-col sm:max-lg:text-center">
                {footer}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
