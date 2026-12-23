'use client';

import { PasswordSchema, type PublicUser } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { FormError } from '@/components/auth/FormError';
import { PasswordField } from '@/components/auth/PasswordField';
import { RetryAfterNotice } from '@/components/auth/RetryAfterNotice';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { useRouter } from '@/i18n/navigation';
import { useErrorText } from '@/lib/forms/error-text';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { SavedTick } from './SavedTick';
import { SettingsRow } from './SettingsRow';
import { SettingsSection } from './SettingsSection';
import { TwoFactorSettings } from './TwoFactorSettings';

const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    password: PasswordSchema,
    repeat: z.string().min(1),
  })
  .refine((value) => value.password === value.repeat, {
    path: ['repeat'],
    params: { messageKey: 'passwordMismatch' },
  });

const isWrongPassword = (error: unknown) =>
  error instanceof ApiError && error.code === 'AUTH_INVALID_CREDENTIALS';

/**
 * Settings → Security: three groups, each named once: the password (or why there is none),
 * two-step sign-in, and the signed-in devices with one row to sign out of them all. Your data and deleting
 * the account live in Settings → Account.
 */
export function SecuritySettings({ user }: { user: PublicUser }) {
  const t = useTranslations('settings.security');
  const tf = useTranslations('twoFactor');

  return (
    <div className="stack-sheets">
      <SettingsSection
        id="password"
        title={t('password.title')}
        intro={user.hasPassword ? t('password.intro') : undefined}
      >
        {user.hasPassword ? (
          <ChangePasswordForm />
        ) : (
          <p className="max-w-read leading-relaxed">{t('password.google')}</p>
        )}
      </SettingsSection>
      <SettingsSection id="two-step" title={tf('title')} intro={tf('intro')} rows>
        <li className="px-4 py-4 sm:px-5">
          <TwoFactorSettings hasPassword={user.hasPassword} />
        </li>
      </SettingsSection>
      <SettingsSection id="devices" title={t('devices.title')} rows>
        <SettingsRow title={t('devices.row')} description={t('logoutAll.intro')}>
          <LogoutEverywhere />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}

function ChangePasswordForm() {
  const t = useTranslations('settings.security.password');
  const tFields = useTranslations('auth.fields');
  const tAuth = useTranslations('auth');
  const client = useApiClient();
  const { setUser } = useSession();
  // Success is said beside the button it answers; it goes as soon as a field changes again.
  const [changed, setChanged] = useState(false);

  const api = useApiForm(ChangePasswordSchema, {
    defaultValues: { currentPassword: '', password: '', repeat: '' },
    onSubmit: async ({ currentPassword, password }) => {
      try {
        const { user } = await unwrap(
          client.POST('/api/v1/me/password', { body: { currentPassword, newPassword: password } }),
        );
        setUser(user);
        api.form.reset();
        setChanged(true);
      } catch (error) {
        if (!isWrongPassword(error)) throw error;
        api.form.setError(
          'currentPassword',
          { type: 'server', message: t('wrongCurrent') },
          { shouldFocus: true },
        );
      }
    },
  });
  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = api;

  useEffect(() => {
    const watcher = form.watch((_, { type }) => {
      if (type === 'change') setChanged(false);
    });
    return () => watcher.unsubscribe();
  }, [form]);

  return (
    <form noValidate onSubmit={submit} className="grid gap-5 @3xl:grid-cols-3 @3xl:gap-x-6">
      <div className="empty:hidden @3xl:col-span-full">
        <FormError message={formError} />
        <RetryAfterNotice seconds={retryInSeconds} />
      </div>
      <Field label={tFields('currentPassword')} error={fieldError('currentPassword')}>
        <PasswordField autoComplete="current-password" {...form.register('currentPassword')} />
      </Field>
      <Field
        label={tFields('newPassword')}
        hint={tAuth('register.passwordHint')}
        error={fieldError('password')}
      >
        <PasswordField autoComplete="new-password" {...form.register('password')} />
      </Field>
      <Field label={tFields('repeatPassword')} error={fieldError('repeat')}>
        <PasswordField autoComplete="new-password" {...form.register('repeat')} />
      </Field>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 @3xl:col-span-full">
        <Button type="submit" size="lg" loading={busy} disabled={disabled}>
          {t('submit')}
        </Button>
        <p role="status" className="min-w-0 text-sm font-semibold">
          {changed && <SavedTick>{t('changed')}</SavedTick>}
        </p>
      </div>
    </form>
  );
}

function LogoutEverywhere() {
  const t = useTranslations('settings.security');
  const errorText = useErrorText();
  const client = useApiClient();
  const { forget } = useSession();
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await unwrap(client.POST('/api/v1/auth/logout-all'));
      setOpen(false);
      forget();
      toast.show(t('logoutAll.done'));
      router.replace('/');
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)} className="max-w-full text-center">
        {t('logoutAll.open')}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('logoutAll.title')}>
        <div className="flex flex-col gap-5">
          <p className="leading-relaxed">{t('logoutAll.body')}</p>
          <FormError message={error} />
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <Button onClick={confirm} loading={busy}>
              {t('logoutAll.submit')}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
