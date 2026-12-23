'use client';

import { ChangeEmailRequestSchema, type PublicUser } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { FormError } from '@/components/auth/FormError';
import { PasswordField } from '@/components/auth/PasswordField';
import { RetryAfterNotice } from '@/components/auth/RetryAfterNotice';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS } from '@/components/ui/inputs';
import { useRequestEmailChange } from '@/lib/account/email-change';
import { useErrorText } from '@/lib/forms/error-text';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';

/**
 * The dialog behind "Change" in the email row: the new address and the current password, then the code when
 * two-step sign-in is on (the API asks for it, as at sign-in). `onAsked` runs once the link is on its way.
 * An account without a password is offered the link to set one first.
 */
export function ChangeEmailDialog({
  user,
  open,
  onClose,
  onAsked,
}: {
  user: PublicUser;
  open: boolean;
  onClose(): void;
  onAsked(): void;
}) {
  const t = useTranslations('settings.account.email.dialog');
  return (
    <Dialog open={open} onClose={onClose} title={t('title')}>
      {user.hasPassword ? (
        <ChangeEmailForm currentEmail={user.email} onCancel={onClose} onAsked={onAsked} />
      ) : (
        <SetPasswordFirst email={user.email} onClose={onClose} />
      )}
    </Dialog>
  );
}

function ChangeEmailForm({
  currentEmail,
  onCancel,
  onAsked,
}: {
  currentEmail: string;
  onCancel(): void;
  onAsked(): void;
}) {
  const t = useTranslations('settings.account.email');
  const tAuth = useTranslations('auth');
  const tSecurity = useTranslations('settings.security');
  const tValidation = useTranslations('validation');
  const request = useRequestEmailChange();
  const [needCode, setNeedCode] = useState(false);
  const schema = useMemo(
    () =>
      ChangeEmailRequestSchema.refine((value) => value.newEmail !== currentEmail, {
        path: ['newEmail'],
        message: t('dialog.same'),
      }),
    [currentEmail, t],
  );

  /** Which field an answer of the API belongs to, in words; null for a failure of the whole form. */
  function refusal(
    error: ApiError,
  ): { field: 'newEmail' | 'password' | 'code'; text: string } | 'code-needed' | null {
    if (error.code === 'AUTH_CODE_REQUIRED')
      return needCode ? { field: 'code', text: tValidation('required') } : 'code-needed';
    if (error.code === 'AUTH_CODE_INVALID') return { field: 'code', text: t('dialog.wrongCode') };
    if (error.code === 'AUTH_INVALID_CREDENTIALS')
      return { field: 'password', text: tSecurity('password.wrongCurrent') };
    if (error.fields?.['newEmail']) return { field: 'newEmail', text: t('dialog.unusable') };
    return null;
  }

  const api = useApiForm(schema, {
    defaultValues: { newEmail: '', password: '' },
    onSubmit: async (body) => {
      try {
        await request(body);
      } catch (error) {
        const refused = error instanceof ApiError ? refusal(error) : null;
        if (!refused) throw error;
        if (refused === 'code-needed') setNeedCode(true);
        else
          api.form.setError(refused.field, { type: 'server', message: refused.text }, { shouldFocus: true });
        return;
      }
      onAsked();
    },
  });
  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = api;

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="leading-relaxed">{t('dialog.body')}</p>
      <FormError message={formError} />
      <RetryAfterNotice seconds={retryInSeconds} />
      <Field label={t('dialog.newEmail')} error={fieldError('newEmail')}>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          className={INPUT_CLASS}
          {...form.register('newEmail')}
        />
      </Field>
      <Field label={tAuth('fields.currentPassword')} error={fieldError('password')}>
        <PasswordField autoComplete="current-password" {...form.register('password')} />
      </Field>
      {needCode && (
        <Field label={tAuth('login.code')} hint={tAuth('login.codeHint')} error={fieldError('code')}>
          <input
            autoFocus
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            className={`${INPUT_CLASS} font-mono text-2xl tracking-[0.4em]`}
            {...form.register('code', {
              setValueAs: (value: string) => (value ? value.replace(/\D/g, '') : undefined),
            })}
          />
        </Field>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onCancel}>
          {tSecurity('cancel')}
        </Button>
        <Button type="submit" loading={busy} disabled={disabled}>
          {t('dialog.submit')}
        </Button>
      </div>
    </form>
  );
}

/** A Google or Apple account: the link that sets a first password is the "forgot password" one. */
function SetPasswordFirst({ email, onClose }: { email: string; onClose(): void }) {
  const t = useTranslations('settings.account.email.noPassword');
  const errorText = useErrorText();
  const client = useApiClient();
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | { error: string }>('idle');

  async function send() {
    setState('busy');
    try {
      await unwrap(client.POST('/api/v1/auth/forgot-password', { body: { email } }));
      setState('sent');
    } catch (error) {
      setState({ error: errorText(error) });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <p role="status" className="leading-relaxed [overflow-wrap:anywhere]">
        {state === 'sent' ? t('sent') : t('body', { email })}
      </p>
      <FormError message={typeof state === 'object' ? state.error : null} />
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          {t('close')}
        </Button>
        {state !== 'sent' && (
          <Button onClick={send} loading={state === 'busy'}>
            {t('submit')}
          </Button>
        )}
      </div>
    </div>
  );
}
