'use client';

import type { PublicUser } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { RetryAfterNotice } from '@/components/auth/RetryAfterNotice';
import { useResendVerification } from '@/components/auth/use-resend-verification';
import { Button } from '@/components/ui/Button';
import { useCancelEmailChange, useEmailChange, useResendEmailChange } from '@/lib/account/email-change';
import { useErrorText } from '@/lib/forms/error-text';
import { ApiError } from '@/lib/session/api-error';
import { useSession } from '@/lib/session/SessionProvider';
import { useCountdown } from '@/lib/use-countdown';
import { ChangeEmailDialog } from './ChangeEmail';
import { SettingsRow } from './SettingsRow';
import { Tick } from './Tick';

/**
 * The address the account signs in with and gets its mail at: confirmed, or not yet with "Send again", and
 * "Change". A change waits for the link sent to the new address; meanwhile the row says so and offers
 * to send the link again or to cancel, and the address on top stays the one in use.
 */
export function EmailRow({ user }: { user: PublicUser }) {
  const t = useTranslations('settings.account.email');
  const tv = useTranslations('banner.verifyEmail');
  const errorText = useErrorText();
  const { refresh } = useSession();
  const verification = useResendVerification({ toast: false });
  const change = useEmailChange();
  const resend = useResendEmailChange();
  const cancel = useCancelEmailChange();
  const wait = useCountdown();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<'resent' | 'cancelled' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const statusRef = useRef<HTMLSpanElement>(null);

  const pending = change.data?.pending ?? null;

  // The waiting change is gone: most likely the link was opened elsewhere, so ask who I am again.
  const waitedFor = useRef<string | null>(null);
  useEffect(() => {
    if (waitedFor.current && !pending) void refresh();
    waitedFor.current = pending?.email ?? null;
  }, [pending, refresh]);

  // The button that was pressed leaves with the state it belonged to: the focus goes to what the row says now.
  const focusStatus = () => requestAnimationFrame(() => statusRef.current?.focus());

  async function sendAgain() {
    setError(null);
    setNote(null);
    try {
      await resend.mutateAsync();
      setNote('resent');
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'RATE_LIMITED' && failure.retryAfterSeconds)
        wait.start(failure.retryAfterSeconds);
      else if (failure instanceof ApiError && failure.code === 'NOT_FOUND') void change.refetch();
      else setError(errorText(failure));
    }
  }

  async function stop() {
    setError(null);
    setNote(null);
    try {
      await cancel.mutateAsync();
      setNote('cancelled');
      focusStatus();
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  return (
    <SettingsRow
      title={
        <>
          <span className="sr-only">{t('label')}: </span>
          <span data-account-email="" translate="no">
            {user.email}
          </span>
        </>
      }
      description={
        <span className="flex flex-col gap-1">
          {user.emailVerified ? (
            <span
              data-email-state="confirmed"
              className="text-ink inline-flex items-center gap-1.5 font-bold"
            >
              <Tick />
              {t('confirmed')}
            </span>
          ) : (
            !pending && (
              <span data-email-state="unconfirmed">{verification.sent ? tv('sent') : t('notConfirmed')}</span>
            )
          )}
          <span
            ref={statusRef}
            tabIndex={-1}
            aria-live="polite"
            className="flex flex-col gap-1 focus:outline-none"
          >
            {pending && (
              <span data-email-state="waiting" className="mt-1.5 flex flex-col gap-0.5">
                <span className="text-ink font-bold">
                  {t.rich('waiting', {
                    email: pending.email,
                    mail: (chunks) => <span translate="no">{chunks}</span>,
                  })}
                </span>
                <span>{note === 'resent' ? t('resent') : t('waitingHint')}</span>
              </span>
            )}
            {!pending && note === 'cancelled' && <span>{t('cancelled')}</span>}
          </span>
          {error && (
            <span role="alert" className="font-bold text-[var(--danger)]">
              {error}
            </span>
          )}
        </span>
      }
    >
      {pending ? (
        <span className="flex flex-col items-start gap-1">
          <span className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              onClick={sendAgain}
              loading={resend.isPending}
              disabled={wait.secondsLeft > 0 || cancel.isPending}
            >
              {t('resend')}
            </Button>
            <Button
              variant="ghost"
              onClick={stop}
              loading={cancel.isPending}
              disabled={resend.isPending}
              aria-label={t('cancelLabel')}
            >
              {t('cancel')}
            </Button>
          </span>
          <RetryAfterNotice seconds={wait.secondsLeft} inline />
        </span>
      ) : (
        <span className="flex flex-col items-start gap-1">
          <span className="flex flex-wrap gap-2">
            {!user.emailVerified && (
              <Button
                variant="ghost"
                onClick={verification.resend}
                loading={verification.busy}
                disabled={verification.retryInSeconds > 0}
              >
                {tv('resend')}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => setOpen(true)}
              disabled={change.isPending}
              aria-label={t('changeLabel')}
            >
              {t('change')}
            </Button>
          </span>
          <RetryAfterNotice seconds={verification.retryInSeconds} inline />
        </span>
      )}
      {/* Inside the row: the group is a list, which holds nothing but rows. */}
      <ChangeEmailDialog
        user={user}
        open={open}
        onClose={() => setOpen(false)}
        onAsked={() => {
          setOpen(false);
          setNote(null);
          setError(null);
          focusStatus();
        }}
      />
    </SettingsRow>
  );
}
