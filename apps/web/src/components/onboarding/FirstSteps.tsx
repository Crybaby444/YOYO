'use client';

import { useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { RetryAfterNotice } from '@/components/auth/RetryAfterNotice';
import { useResendVerification } from '@/components/auth/use-resend-verification';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { Dialog } from '@/components/ui/Dialog';
import { useDealsSummary } from '@/lib/deals/queries';
import { PUBLIC_FEES } from '@/lib/fees';
import { useMyListings } from '@/lib/listings/queries';
import { useSession } from '@/lib/session/SessionProvider';

/** How long a new account sees its first steps: its first month (the month it rents without a fee). */
const FIRST_MONTH_MS = 30 * 24 * 60 * 60 * 1000;

type StepKey = 'account' | 'email' | 'identity' | 'about' | 'first';
type Step = { key: StepKey; done: boolean; href?: string };

/**
 * The owner strip on one's own profile (owner, 2026-12-11: the big "first steps" sheet
 * must not dominate the profile): one slim row over the tabs, "First steps 2 of 5 · Next: confirm your email",
 * that opens the whole list in a dialog. The list is what is done and what is left to rent and lend safely,
 * each with its way there, and the first month without a service fee (owner, 2026-11-26).
 *
 * Shown to the signed-in person only, on their own profile, in their first month until every step is done;
 * after that month only while the email is unconfirmed (it used to be a reminder of its own). Then it is gone.
 */
export function FirstSteps({ forUserId }: { forUserId?: string }) {
  const t = useTranslations('firstSteps');
  const { user, status } = useSession();
  const signedIn = status === 'authenticated' && !!user && user.role !== 'ADMIN';
  const listings = useMyListings(signedIn ? 'ALL' : null);
  const deals = useDealsSummary(signedIn);
  const now = useNow({ updateInterval: 60 * 60 * 1000 });
  const [open, setOpen] = useState(false);
  if (!signedIn || !user) return null;
  // On a profile: only on one's own.
  if (forUserId && forUserId !== user.id) return null;
  const firstMonth = now.getTime() - new Date(user.createdAt).getTime() <= FIRST_MONTH_MS;
  if (!firstMonth && user.emailVerified) return null;
  if (listings.isPending || deals.isPending) return null;

  const hasFirst =
    (listings.data?.length ?? 0) > 0 ||
    (deals.data ? deals.data.renter.open + deals.data.owner.open > 0 : false);
  // The account itself counts: a new person starts at 1 of 5, already on the way, not at nothing.
  const steps: Step[] = [
    { key: 'account', done: true },
    { key: 'email', done: user.emailVerified },
    { key: 'identity', done: user.identityVerified, href: '/verify-identity' },
    { key: 'about', done: Boolean(user.about?.trim() && user.city), href: '/settings/profile' },
    { key: 'first', done: hasFirst, href: '/c' },
  ];
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  if (!next) return null;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        data-first-steps=""
        className="group/strip border-ink/15 bg-surface hover:border-ink/40 focus-visible:outline-ink rounded-media ease-yoyo flex w-full items-center gap-3.5 border px-3.5 py-3 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-3 sm:gap-4 sm:px-5"
      >
        <ProgressRing done={done} total={steps.length} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-bold">
            {t('title')}
            {/* The ring shows how far; a screen reader hears it in words. */}
            <span className="sr-only"> · {t('progress', { done, total: steps.length })}</span>
          </span>
          <span className="text-ink/75 text-sm leading-snug" data-next-step={next.key}>
            {t('next', { step: t(`steps.${next.key}.title`) })}
          </span>
        </span>
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="text-ink/60 group-hover/strip:text-ink ease-yoyo size-5 shrink-0 fill-none stroke-current [stroke-width:1.75] transition-transform duration-200 [stroke-linecap:round] [stroke-linejoin:round] group-hover/strip:translate-x-0.5"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('title')}>
        <div className="flex flex-col gap-5" data-first-steps-list="">
          <p className="m-0 flex flex-col gap-2.5">
            <span className="text-ink/75 text-sm font-semibold tabular-nums">
              {t('progress', { done, total: steps.length })}
            </span>
            {/* How far, at a glance: one flat segment per step, the done ones in the accent. */}
            <span data-progress="" aria-hidden="true" className="grid w-full grid-cols-5 gap-1.5">
              {steps.map((step) => (
                <span
                  key={step.key}
                  data-done={step.done ? '' : undefined}
                  className={`h-1.5 rounded-full ${step.done ? 'bg-accent' : 'bg-ink/10'}`}
                />
              ))}
            </span>
          </p>
          <ol className="border-ink/10 divide-ink/10 m-0 flex list-none flex-col divide-y border-y p-0">
            {steps.map((step) => (
              <li key={step.key} data-step={step.key} data-done={step.done || undefined}>
                <StepRow
                  step={step}
                  label={t(`steps.${step.key}.title`)}
                  hint={step.done ? t('done') : t(`steps.${step.key}.hint`)}
                  action={step.key === 'email' && !step.done ? <ResendButton /> : undefined}
                />
              </li>
            ))}
          </ol>
          {firstMonth && PUBLIC_FEES.welcomeDays > 0 && (
            <p className="text-ink/80 m-0 flex items-center gap-2 text-sm leading-relaxed">
              <span aria-hidden="true" className="bg-accent size-2 shrink-0 rounded-full" />
              {t('welcome', { days: PUBLIC_FEES.welcomeDays })}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}

/** How many steps are done, as a ring that fills step by step, with the count in it. */
function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 19;
  const length = 2 * Math.PI * r;
  return (
    <span aria-hidden="true" className="relative grid size-11 shrink-0 place-items-center sm:size-12">
      <svg viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90">
        <circle cx="24" cy="24" r={r} className="stroke-ink/10 fill-none [stroke-width:4]" />
        <circle
          cx="24"
          cy="24"
          r={r}
          data-ring=""
          strokeDasharray={length}
          strokeDashoffset={length * (1 - done / total)}
          className="stroke-ink fill-none [stroke-width:4] [stroke-linecap:round]"
        />
      </svg>
      <span className="text-xs font-bold tabular-nums">
        {done}/{total}
      </span>
    </span>
  );
}

/** "Send again" for the confirmation email, on its step; a countdown when asked too often. */
function ResendButton() {
  const t = useTranslations('banner.verifyEmail');
  const { resend, busy, retryInSeconds } = useResendVerification();
  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        variant="ghost"
        size="md"
        onClick={resend}
        loading={busy}
        disabled={retryInSeconds > 0}
        className="min-h-9 px-3.5 text-xs"
      >
        {t('resend')}
      </Button>
      <RetryAfterNotice seconds={retryInSeconds} inline />
    </span>
  );
}

function StepRow({
  step,
  label,
  hint,
  action,
}: {
  step: Step;
  label: string;
  hint: string;
  action?: React.ReactNode;
}) {
  const body = (
    <>
      <span
        aria-hidden="true"
        className={`grid size-7 shrink-0 place-items-center rounded-full border ${step.done ? 'bg-accent text-accent-fg border-accent' : 'border-ink/35'}`}
      >
        {step.done && (
          <svg
            viewBox="0 0 24 24"
            className="size-4 fill-none stroke-current [stroke-width:2.5] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`font-bold ${step.done ? 'text-ink/60 line-through decoration-1' : ''}`}>
          {label}
        </span>
        <span className="text-ink/70 text-sm">{hint}</span>
        {/* Under the words, never beside them: a long Latvian or Russian button would squeeze the title. */}
        {action && (
          <span className="mt-2.5 flex" data-step-action="">
            {action}
          </span>
        )}
      </span>
    </>
  );
  const row = 'flex min-h-16 items-center gap-3 py-3';
  return step.done || !step.href ? (
    <div className={row}>{body}</div>
  ) : (
    <Link href={step.href} className={`${row} group hover:text-ink transition-colors`}>
      {body}
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="text-ink/60 ease-yoyo size-5 shrink-0 fill-none stroke-current [stroke-width:1.75] transition-transform duration-200 [stroke-linecap:round] [stroke-linejoin:round] group-hover:translate-x-0.5"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
