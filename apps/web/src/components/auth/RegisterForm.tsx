'use client';

import { z } from 'zod';
import { RegisterRequestSchema } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS_LG as INPUT_CLASS } from '@/components/ui/inputs';
import { Link } from '@/i18n/navigation';
import { useApiForm } from '@/lib/forms/use-api-form';
import { unwrap } from '@/lib/session/api-error';
import { safeNext } from '@/lib/session/safe-next';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { AuthCard, BackToCode, TEXT_LINK } from './AuthCard';
import { FormError } from './FormError';
import { GoogleButton } from './GoogleButton';
import { ConsentTicks, UsernameStatus } from './IdentityFields';
import { useLeaveWhenSignedIn, withNext } from './LoginForm';
import { PasswordField } from './PasswordField';
import { RetryAfterNotice } from './RetryAfterNotice';

/** The two ticks are checkboxes here (false until ticked); the API takes them as `true`. */
const Tick = (messageKey: 'adult' | 'dataConsent') => z.boolean().refine(Boolean, { params: { messageKey } });
const RegisterFormSchema = RegisterRequestSchema.omit({ locale: true }).extend({
  adult: Tick('adult'),
  dataConsent: Tick('dataConsent'),
});

type PasswordStrength = 0 | 1 | 2 | 3;

/**
 * A rough hint, not a rule (the API only asks for 8+ characters): 1 weak, 2 okay, 3 strong, by
 * length and by how many kinds of characters it mixes (lower, upper, digits, other). 0 when empty.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length === 0) return 0;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter((re) => re.test(password)).length;
  if (password.length >= 20 || (password.length >= 12 && kinds >= 3)) return 3;
  if (password.length >= 10 && kinds >= 2) return 2;
  return 1;
}

const LEVEL = { 1: 'weak', 2: 'fair', 3: 'strong' } as const;
// Weak is the warning red, fair is half ink, strong is full ink (one light theme, no blue: owner, 2026-12-10).
const BAR_COLOUR = {
  1: 'bg-[var(--sticker-ember)]',
  2: 'bg-ink/50',
  3: 'bg-ink',
} as const;

function StrengthMeter({ password }: { password: string }) {
  const t = useTranslations('auth.strength');
  const level = passwordStrength(password);
  if (level === 0) return null;
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden="true" className="flex flex-1 gap-1">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={`border-ink rounded-pill h-2 flex-1 border ${bar <= level ? BAR_COLOUR[level] : 'bg-surface'}`}
          />
        ))}
      </div>
      <p className="text-sm font-bold" aria-live="polite">
        {t('label')}: {t(LEVEL[level])}
      </p>
    </div>
  );
}

export function RegisterForm({ next }: { next: string | null }) {
  const t = useTranslations('auth');
  const locale = useLocale();
  const client = useApiClient();
  const { setUser } = useSession();
  // After signing up: confirm who you are, or skip it (owner, 2026-11-16). The signed-in redirect
  // below takes the person there, so it never races a second redirect to `next`.
  const [after, setAfter] = useState<string | null>(next);
  useLeaveWhenSignedIn(after);

  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = useApiForm(
    RegisterFormSchema,
    {
      defaultValues: { name: '', username: '', adult: false, dataConsent: false, email: '', password: '' },
      onSubmit: async (values) => {
        const body = {
          ...values,
          adult: true as const,
          dataConsent: true as const,
          locale: locale as 'en' | 'lv' | 'ru',
        };
        const { user } = await unwrap(client.POST('/api/v1/auth/register', { body }));
        setAfter(`/verify-identity?next=${encodeURIComponent(safeNext(next))}`);
        setUser(user);
      },
    },
  );
  const password = form.watch('password') ?? '';
  const username = form.watch('username') ?? '';

  return (
    <AuthCard
      title={t('register.title')}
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
          {t('register.haveAccount')}{' '}
          <Link href={withNext('/login/password', next)} className={TEXT_LINK}>
            {t('register.signIn')}
          </Link>
        </p>
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError message={formError} />
        <RetryAfterNotice seconds={retryInSeconds} />
        <Field label={t('fields.fullName')} hint={t('register.fullNameHint')} error={fieldError('name')}>
          <input type="text" autoComplete="name" className={INPUT_CLASS} {...form.register('name')} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <Field
            label={t('fields.username')}
            hint={t('register.usernameHint')}
            error={fieldError('username')}
          >
            <input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={21}
              placeholder="olga.k"
              className={INPUT_CLASS}
              {...form.register('username')}
            />
          </Field>
          <UsernameStatus username={username} />
        </div>
        <Field label={t('fields.email')} error={fieldError('email')}>
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            className={INPUT_CLASS}
            {...form.register('email')}
          />
        </Field>
        <Field label={t('fields.password')} hint={t('register.passwordHint')} error={fieldError('password')}>
          <PasswordField size="lg" autoComplete="new-password" {...form.register('password')} />
        </Field>
        <StrengthMeter password={password} />
        <ConsentTicks
          adult={{ input: form.register('adult'), error: fieldError('adult') }}
          dataConsent={{ input: form.register('dataConsent'), error: fieldError('dataConsent') }}
        />
        <Button type="submit" size="lg" loading={busy} disabled={disabled}>
          {t('register.submit')}
        </Button>
      </form>
      <GoogleButton next={next} orFirst />
    </AuthCard>
  );
}
