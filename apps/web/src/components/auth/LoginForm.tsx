'use client';

import { isOAuthErrorCode, LoginRequestSchema } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS, INPUT_CLASS_LG } from '@/components/ui/inputs';
import { Link, useRouter } from '@/i18n/navigation';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { afterSignIn, safeNext } from '@/lib/session/safe-next';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { AuthCard, BackToCode, TEXT_LINK } from './AuthCard';
import { FormError } from './FormError';
import { GoogleButton } from './GoogleButton';
import { PasswordField } from './PasswordField';
import { RetryAfterNotice } from './RetryAfterNotice';

/** `/register?next=…` and friends: carries a safe next page along between the auth screens. */
export function withNext(path: string, next: string | null): string {
  const target = safeNext(next);
  return target === '/' ? path : `${path}?next=${encodeURIComponent(target)}`;
}

/** Sends a signed-in person on to `next` (the sign-in screens are for visitors). */
export function useLeaveWhenSignedIn(next: string | null): void {
  const { status, user } = useSession();
  const router = useRouter();
  const role = user?.role ?? 'USER';
  useEffect(() => {
    if (status === 'authenticated') router.replace(afterSignIn(role, next));
  }, [status, role, next, router]);
}

export function LoginForm({ next, oauthError }: { next: string | null; oauthError: string | null }) {
  const t = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const client = useApiClient();
  const { setUser } = useSession();
  const router = useRouter();
  useLeaveWhenSignedIn(next);
  // Two-step sign-in: the API answers AUTH_CODE_REQUIRED after a right password; then the code field shows.
  const [needCode, setNeedCode] = useState(false);

  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = useApiForm(
    LoginRequestSchema,
    {
      defaultValues: { email: '', password: '' },
      onSubmit: async (body) => {
        let user;
        try {
          ({ user } = await unwrap(client.POST('/api/v1/auth/login', { body })));
        } catch (error) {
          if (error instanceof ApiError && error.code === 'AUTH_CODE_REQUIRED' && !body.code) {
            setNeedCode(true);
            return;
          }
          throw error;
        }
        setUser(user);
        router.replace(afterSignIn(user.role, next));
      },
    },
  );

  const oauthMessage = isOAuthErrorCode(oauthError) ? tErrors(oauthError) : null;

  return (
    <AuthCard
      title={t('login.title')}
      focused={{
        next,
        aside: (
          <BackToCode
            href={withNext('/login', next)}
            label={t('flow.backToCode')}
            note={t('flow.codeNote')}
          />
        ),
      }}
      footer={
        <p>
          {t('login.noAccount')}{' '}
          <Link href={withNext('/register/password', next)} className={TEXT_LINK}>
            {t('login.register')}
          </Link>
        </p>
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError message={formError ?? (form.formState.submitCount === 0 ? oauthMessage : null)} />
        <RetryAfterNotice seconds={retryInSeconds} />
        <Field label={t('fields.email')} error={fieldError('email')}>
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            className={INPUT_CLASS_LG}
            {...form.register('email')}
          />
        </Field>
        <Field label={t('fields.password')} error={fieldError('password')}>
          <PasswordField size="lg" autoComplete="current-password" {...form.register('password')} />
        </Field>
        {needCode && (
          <div className="border-ink/15 rounded-media flex flex-col gap-3 border p-4">
            <p className="font-semibold">{t('login.codeTitle')}</p>
            <p className="text-ink/75 -mt-2 text-sm">{t('login.codeHint')}</p>
            <Field label={t('login.code')} error={fieldError('code')}>
              <input
                autoFocus
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                className={`${INPUT_CLASS} font-mono text-2xl tracking-[0.4em]`}
                {...form.register('code', {
                  setValueAs: (v: string) => (v ? v.replace(/\D/g, '') : undefined),
                })}
              />
            </Field>
          </div>
        )}
        <Link
          href="/forgot-password"
          className={`${TEXT_LINK} -my-3 inline-flex min-h-11 items-center self-start text-sm sm:-mt-2 sm:mb-0 sm:min-h-0`}
        >
          {t('login.forgot')}
        </Link>
        <Button type="submit" size="lg" loading={busy} disabled={disabled}>
          {t('login.submit')}
        </Button>
      </form>
      <GoogleButton next={next} orFirst />
    </AuthCard>
  );
}
