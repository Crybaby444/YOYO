'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { FormError } from '@/components/auth/FormError';
import { PasswordField } from '@/components/auth/PasswordField';
import { RetryAfterNotice } from '@/components/auth/RetryAfterNotice';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS } from '@/components/ui/inputs';
import { useToast } from '@/components/ui/Toast';
import { useRouter } from '@/i18n/navigation';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';

const isWrongPassword = (error: unknown) =>
  error instanceof ApiError && error.code === 'AUTH_INVALID_CREDENTIALS';

/** Delete the account: a button and a dialog that asks for the word (and the password, when there is one). */
export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations('settings.security');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        onClick={() => setOpen(true)}
        // `!`: Button's ghost edge (border-ink) and hover (bg-mist) would otherwise win; this one is red at rest.
        className="self-start border-[var(--danger)]! hover:bg-[var(--danger)]! hover:text-[#f4f1e6]!"
      >
        {t('delete.open')}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('delete.title')}>
        <DeleteAccountForm hasPassword={hasPassword} onCancel={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function DeleteAccountForm({ hasPassword, onCancel }: { hasPassword: boolean; onCancel(): void }) {
  const t = useTranslations('settings.security');
  const locale = useLocale();
  const client = useApiClient();
  const { forget } = useSession();
  const toast = useToast();
  const router = useRouter();
  const word = t('delete.word');

  // Google-only accounts have no password to give; the API asks for none from them.
  const schema = useMemo(
    () => z.object({ word: z.string(), password: hasPassword ? z.string().min(1).max(128) : z.string() }),
    [hasPassword],
  );
  const api = useApiForm(schema, {
    defaultValues: { word: '', password: '' },
    onSubmit: async ({ password }) => {
      try {
        await unwrap(client.DELETE('/api/v1/me', { body: hasPassword ? { password } : {} }));
      } catch (error) {
        if (!isWrongPassword(error)) throw error;
        api.form.setError(
          'password',
          { type: 'server', message: t('password.wrongCurrent') },
          { shouldFocus: true },
        );
        return;
      }
      forget();
      toast.show(t('delete.done'));
      router.replace('/');
    },
  });
  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = api;
  const typed = form.watch('word') ?? '';
  const confirmed = typed.trim().toLocaleUpperCase(locale) === word.toLocaleUpperCase(locale);

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="leading-relaxed">{t('delete.body')}</p>
      <FormError message={formError} />
      <RetryAfterNotice seconds={retryInSeconds} />
      <Field label={t('delete.confirmLabel', { word })} error={fieldError('word')}>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          className={INPUT_CLASS}
          {...form.register('word')}
        />
      </Field>
      {hasPassword && (
        <Field label={t('delete.passwordLabel')} error={fieldError('password')}>
          <PasswordField autoComplete="current-password" {...form.register('password')} />
        </Field>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          loading={busy}
          disabled={disabled || !confirmed}
          className="border-[var(--danger)] bg-[var(--danger)] text-[#f4f1e6]"
        >
          {t('delete.submit')}
        </Button>
      </div>
    </form>
  );
}
