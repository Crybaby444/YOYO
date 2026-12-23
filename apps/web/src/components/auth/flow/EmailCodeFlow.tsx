'use client';

import { EmailSchema, isOAuthErrorCode } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS_LG } from '@/components/ui/inputs';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useErrorText } from '@/lib/forms/error-text';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { afterSignIn, safeNext } from '@/lib/session/safe-next';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { useCountdown } from '@/lib/use-countdown';
import { TEXT_LINK } from '../AuthCard';
import { FormError } from '../FormError';
import { GoogleButton } from '../GoogleButton';
import { Tick } from '../IdentityFields';
import { withNext } from '../LoginForm';
import { RetryAfterNotice } from '../RetryAfterNotice';
import { AuthFrame } from './AuthFrame';
import type { FlowStep } from './steps';
import { CodeInput, CODE_LENGTH } from './CodeInput';
import { clearFlow, flowSnapshot, subscribeFlow, writeFlow, type FlowState } from './flow-state';

/** The API sends one code a minute per address. */
export const RESEND_AFTER_SECONDS = 60;

type FlowProps = {
  step: FlowStep;
  next: string | null;
  oauthError: string | null;
};

/** `/login?step=code&next=…`: the steps are addresses, so the browser's Back goes a step back. */
function useGoTo(next: string | null) {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (step: FlowStep, how: 'push' | 'replace' = 'push') => {
      const query = new URLSearchParams();
      if (step !== 'email') query.set('step', step);
      const target = safeNext(next);
      if (target !== '/') query.set('next', target);
      const qs = query.toString();
      router[how](qs ? `${pathname}?${qs}` : pathname, { scroll: true });
    },
    [router, pathname, next],
  );
}

/**
 * Sign in or sign up with a code from the email, one question per screen:
 * 1 Email → 2 Code → (a new address) 3 About you → 4 ID check, now or later. An existing account is signed in
 * at step 2 (with its authenticator code when two-step sign-in is on) and goes on to `next`. What the steps
 * need survives a reload in this tab (sessionStorage): the address and when its code was sent, and the
 * short-lived sign-up ticket. Password sign-in and sign-up stay one link away.
 */
export function EmailCodeFlow({ step, next, oauthError }: FlowProps) {
  // Undefined on the server and in the first render (sessionStorage is the browser's), then the stored state.
  const flow = useSyncExternalStore(subscribeFlow, flowSnapshot, () => undefined);
  const save = useCallback((value: FlowState | null) => {
    if (value) writeFlow(value);
    else clearFlow();
  }, []);

  if (step === 'email')
    return <EmailStep next={next} oauthError={oauthError} flow={flow ?? null} save={save} />;
  // Until the stored state is read (one effect after hydration), nothing to decide on.
  if (flow === undefined)
    return (
      <AuthFrame next={next} step={step} title="">
        {null}
      </AuthFrame>
    );
  if (step === 'code') return <CodeStep next={next} flow={flow} save={save} />;
  if (step === 'about') return <AboutStep next={next} flow={flow} save={save} />;
  return <IdStep next={next} flow={flow} save={save} />;
}

type StepProps = { next: string | null; flow: FlowState | null; save(value: FlowState | null): void };

/** Visitors only on the first two steps: a signed-in person who opens /login goes on to `next`. */
function useLeaveWhenSignedIn(next: string | null) {
  const { status, user } = useSession();
  const router = useRouter();
  const role = user?.role ?? 'USER';
  useEffect(() => {
    if (status === 'authenticated') router.replace(afterSignIn(role, next));
  }, [status, role, next, router]);
}

const EmailFormSchema = z.object({ email: EmailSchema });

function PasswordLink({ next }: { next: string | null }) {
  const t = useTranslations('auth.flow.email');
  return (
    <Link
      href={withNext('/login/password', next)}
      className={`${TEXT_LINK} inline-flex min-h-11 items-center`}
    >
      {t('password')}
    </Link>
  );
}

function EmailStep({ next, oauthError, flow, save }: StepProps & { oauthError: string | null }) {
  const t = useTranslations('auth.flow');
  const tAuth = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const locale = useLocale();
  const client = useApiClient();
  const goTo = useGoTo(next);
  useLeaveWhenSignedIn(next);

  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = useApiForm(
    EmailFormSchema,
    {
      defaultValues: { email: '' },
      onSubmit: async ({ email }) => {
        // Back from step 2 with the same address and a code sent under a minute ago: that code still works.
        const fresh = flow?.email === email && Date.now() - flow.sentAt < RESEND_AFTER_SECONDS * 1000;
        if (!fresh) {
          await unwrap(
            client.POST('/api/v1/auth/email-code', { body: { email, locale: locale as 'en' | 'lv' | 'ru' } }),
          );
          save({ email, sentAt: Date.now() });
        }
        goTo('code');
      },
    },
  );
  // Coming back to change the address: it is already in the field.
  useEffect(() => {
    if (flow?.email && !form.getValues('email')) form.setValue('email', flow.email);
  }, [flow, form]);

  const oauthMessage = isOAuthErrorCode(oauthError) ? tErrors(oauthError) : null;
  return (
    <AuthFrame
      next={next}
      step="email"
      title={t('email.title')}
      subtitle={t('email.subtitle')}
      focusKey="email"
      footer={<PasswordLink next={next} />}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError message={formError ?? (form.formState.submitCount === 0 ? oauthMessage : null)} />
        <RetryAfterNotice seconds={retryInSeconds} />
        <Field label={tAuth('fields.email')} error={fieldError('email')}>
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="name@mail.lv"
            className={INPUT_CLASS_LG}
            {...form.register('email')}
          />
        </Field>
        <Button type="submit" size="lg" loading={busy} disabled={disabled}>
          {t('email.submit')}
        </Button>
      </form>
      <GoogleButton next={next} orFirst />
    </AuthFrame>
  );
}

function CodeStep({ next, flow, save }: StepProps) {
  const t = useTranslations('auth.flow');
  const locale = useLocale();
  const client = useApiClient();
  const { setUser } = useSession();
  const router = useRouter();
  const goTo = useGoTo(next);
  const errorText = useErrorText();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const resend = useCountdown();
  const { start } = resend;
  const signingIn = useRef(false);
  const { status } = useSession();
  const role = useSession().user?.role ?? 'USER';

  useEffect(() => {
    if (status === 'authenticated' && !signingIn.current) router.replace(afterSignIn(role, next));
  }, [status, role, next, router]);

  useEffect(() => {
    if (!flow?.email) goTo('email', 'replace');
    else start(RESEND_AFTER_SECONDS - (Date.now() - flow.sentAt) / 1000);
  }, [flow, goTo, start]);

  const verify = async (emailCode: string, appCode?: string) => {
    if (!flow || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await unwrap(
        client.POST('/api/v1/auth/email-code/verify', {
          body: { email: flow.email, code: emailCode, ...(appCode && { totp: appCode }) },
        }),
      );
      if (result.status === 'signed-in' && result.user) {
        signingIn.current = true;
        save(null);
        setUser(result.user);
        router.replace(afterSignIn(result.user.role, next));
        return;
      }
      if (result.ticket) {
        save({ ...flow, ticket: result.ticket, ticketExpiresAt: result.expiresAt ?? null });
        goTo('about');
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'AUTH_CODE_REQUIRED') {
        setNeedTotp(true);
      } else if (failure instanceof ApiError && failure.code === 'AUTH_CODE_INVALID' && appCode) {
        setTotp('');
        setError(t('totp.wrong'));
      } else if (failure instanceof ApiError && failure.code === 'AUTH_CODE_INVALID') {
        const left = Number(failure.details?.['attemptsLeft'] ?? 0);
        setCode('');
        setError(t('code.wrong', { count: left }));
      } else if (failure instanceof ApiError && failure.code === 'TOKEN_EXPIRED') {
        setCode('');
        setNeedTotp(false);
        setError(t('code.expired'));
        start(0);
      } else {
        setError(errorText(failure));
      }
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const sendAgain = async () => {
    if (!flow) return;
    setError(null);
    setNotice(null);
    try {
      await unwrap(
        client.POST('/api/v1/auth/email-code', {
          body: { email: flow.email, locale: locale as 'en' | 'lv' | 'ru' },
        }),
      );
      save({ email: flow.email, sentAt: Date.now() });
      setCode('');
      setTotp('');
      setNeedTotp(false);
      setNotice(t('code.resent'));
      inputRef.current?.focus();
    } catch (failure) {
      if (failure instanceof ApiError && failure.retryAfterSeconds) start(failure.retryAfterSeconds);
      setError(errorText(failure));
    }
  };

  if (!flow)
    return (
      <AuthFrame next={next} step="code" title={t('code.title')}>
        {null}
      </AuthFrame>
    );

  const message = error ?? notice;
  return (
    <AuthFrame
      next={next}
      step="code"
      title={needTotp ? t('totp.title') : t('code.title')}
      subtitle={
        needTotp ? (
          t('totp.subtitle')
        ) : (
          <>
            {t.rich('code.subtitle', {
              email: flow.email,
              b: (chunks) => (
                <strong className="text-ink font-bold [overflow-wrap:anywhere]">{chunks}</strong>
              ),
            })}{' '}
            <button
              type="button"
              onClick={() => goTo('email')}
              className={`${TEXT_LINK} text-ink relative whitespace-nowrap after:absolute after:-inset-x-2 after:-inset-y-2.5 after:content-['']`}
              data-change-email=""
            >
              {t('code.change')}
            </button>
          </>
        )
      }
      focusKey={needTotp ? 'totp' : 'code'}
      footer={<PasswordLink next={next} />}
    >
      <form
        noValidate
        className="flex flex-col gap-4 sm:gap-5 sm:max-lg:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          if (needTotp) {
            if (totp.length === CODE_LENGTH) void verify(code, totp);
          } else if (code.length === CODE_LENGTH) void verify(code);
        }}
      >
        {needTotp ? (
          <CodeInput
            key="totp"
            label={t('totp.label')}
            value={totp}
            onChange={setTotp}
            onComplete={(value) => void verify(code, value)}
            invalid={Boolean(error)}
            describedBy={message ? errorId : undefined}
            disabled={busy}
            autoFocus
            inputRef={inputRef}
          />
        ) : (
          <CodeInput
            key="code"
            label={t('code.label')}
            value={code}
            onChange={(value) => {
              setCode(value);
              if (value) setError(null);
            }}
            onComplete={(value) => void verify(value)}
            invalid={Boolean(error)}
            describedBy={message ? errorId : undefined}
            disabled={busy}
            autoFocus
            inputRef={inputRef}
          />
        )}
        <p
          id={errorId}
          role={error ? 'alert' : 'status'}
          className={`-mt-1 min-h-6 text-sm sm:max-lg:text-center ${error ? 'font-bold' : 'text-ink/75'}`}
        >
          {busy ? t('code.checking') : message}
        </p>
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={busy}
          // Until the sixth digit: outlined and quiet, not a grey slab; then the one filled button.
          variant={(needTotp ? totp : code).length === CODE_LENGTH ? 'primary' : 'ghost'}
          disabled={(needTotp ? totp : code).length !== CODE_LENGTH}
        >
          {t('email.submit')}
        </Button>
        {!needTotp && (
          <div className="flex flex-row flex-wrap items-center justify-between gap-x-4 text-sm sm:max-lg:flex-col sm:max-lg:text-center">
            {resend.secondsLeft > 0 ? (
              <p className="text-ink/75 min-h-11 content-center tabular-nums" data-resend="waiting">
                {t('code.resendIn', { seconds: resend.secondsLeft })}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void sendAgain()}
                className={`${TEXT_LINK} min-h-11`}
                data-resend="ready"
              >
                {t('code.resend')}
              </button>
            )}
            <p className="text-ink/60 max-sm:min-h-11 max-sm:content-center lg:min-h-11 lg:content-center">
              {t('code.spam')}
            </p>
          </div>
        )}
      </form>
    </AuthFrame>
  );
}

/** Each name on its own; together they are the full name of the contracts (at most 60 characters). */
const AboutSchema = z.object({
  firstName: z.string().trim().min(1).max(29),
  lastName: z.string().trim().min(1).max(30),
  adult: z.boolean().refine(Boolean, { params: { messageKey: 'adult' } }),
  dataConsent: z.boolean().refine(Boolean, { params: { messageKey: 'dataConsent' } }),
});

function ticketAlive(flow: FlowState | null): flow is FlowState & { ticket: string } {
  return Boolean(flow?.ticket) && (!flow?.ticketExpiresAt || Date.parse(flow.ticketExpiresAt) > Date.now());
}

function AboutStep({ next, flow, save }: StepProps) {
  const t = useTranslations('auth.flow');
  const locale = useLocale();
  const client = useApiClient();
  const { status, setUser } = useSession();
  const goTo = useGoTo(next);
  const [expired, setExpired] = useState(false);
  const created = useRef(false);

  // Back from step 4: the account exists already, so step 3 is done.
  useEffect(() => {
    if (status === 'authenticated' && !created.current) goTo('id', 'replace');
  }, [status, goTo]);

  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = useApiForm(AboutSchema, {
    defaultValues: { firstName: '', lastName: '', adult: false, dataConsent: false },
    onSubmit: async ({ firstName, lastName }) => {
      if (!ticketAlive(flow)) {
        setExpired(true);
        return;
      }
      try {
        const { user } = await unwrap(
          client.POST('/api/v1/auth/email-code/register', {
            body: {
              ticket: flow.ticket,
              name: `${firstName} ${lastName}`,
              adult: true,
              dataConsent: true,
              locale: locale as 'en' | 'lv' | 'ru',
            },
          }),
        );
        created.current = true;
        save({ email: flow.email, sentAt: flow.sentAt, firstName });
        setUser(user);
        goTo('id');
      } catch (failure) {
        if (
          failure instanceof ApiError &&
          (failure.code === 'TOKEN_EXPIRED' || failure.code === 'AUTH_EMAIL_TAKEN')
        ) {
          setExpired(true);
          if (failure.code === 'AUTH_EMAIL_TAKEN') throw failure;
          return;
        }
        throw failure;
      }
    },
  });

  const restart = () => {
    save(flow ? { email: flow.email, sentAt: 0 } : null);
    goTo('email');
  };

  if (status !== 'authenticated' && (expired || !ticketAlive(flow)))
    return (
      <AuthFrame next={next} step="about" title={t('about.title')} focusKey="expired">
        <div className="flex flex-col gap-5">
          <FormError message={formError ?? t('about.expired')} />
          <Button size="lg" onClick={restart}>
            {t('about.restart')}
          </Button>
        </div>
      </AuthFrame>
    );

  return (
    <AuthFrame
      next={next}
      step="about"
      title={t('about.title')}
      subtitle={t('about.subtitle')}
      focusKey="about"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4 sm:gap-5">
        <FormError message={formError} />
        <RetryAfterNotice seconds={retryInSeconds} />
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
          <Field label={t('about.firstName')} error={fieldError('firstName')}>
            <input
              type="text"
              autoComplete="given-name"
              autoCapitalize="words"
              className={INPUT_CLASS_LG}
              {...form.register('firstName')}
            />
          </Field>
          <Field label={t('about.lastName')} error={fieldError('lastName')}>
            <input
              type="text"
              autoComplete="family-name"
              autoCapitalize="words"
              className={INPUT_CLASS_LG}
              {...form.register('lastName')}
            />
          </Field>
        </div>
        <fieldset className="flex flex-col sm:gap-3">
          <legend className="sr-only">{t('steps.about')}</legend>
          <Tick label={<AdultLabel />} input={form.register('adult')} error={fieldError('adult')} />
          <Tick
            label={t.rich('about.consent', { terms: legalLink('/terms'), privacy: legalLink('/privacy') })}
            input={form.register('dataConsent')}
            error={fieldError('dataConsent')}
          />
        </fieldset>
        <Button type="submit" size="lg" loading={busy} disabled={disabled}>
          {t('about.submit')}
        </Button>
      </form>
    </AuthFrame>
  );
}

/** The words of a tag in a rich text as a link to a legal page, opened beside the form. */
function legalLink(href: string) {
  return function LegalLink(chunks: ReactNode) {
    return (
      <Link href={href} target="_blank" className="font-bold underline underline-offset-4">
        {chunks}
      </Link>
    );
  };
}

function AdultLabel() {
  return <>{useTranslations('identity')('adult')}</>;
}

function IdStep({ next, flow, save }: StepProps) {
  const t = useTranslations('auth.flow');
  const { status, user } = useSession();
  const goTo = useGoTo(next);
  const firstName = flow?.firstName ?? user?.name.split(' ')[0];
  const target = afterSignIn(user?.role ?? 'USER', next);

  useEffect(() => {
    if (status === 'anonymous') goTo('email', 'replace');
  }, [status, goTo]);
  // The flow is over: nothing of it stays in the tab.
  useEffect(() => {
    if (status === 'authenticated' && flow) save(null);
  }, [status, flow, save]);

  return (
    <AuthFrame next={next} step="id" title={t('id.title')} focusKey="id">
      <div className="flex flex-col gap-5 sm:gap-6">
        <p
          className="flex items-center gap-2 text-base font-bold sm:max-lg:justify-center"
          role="status"
          data-account-ready=""
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <circle cx="12" cy="12" r="9.5" />
            <path d="m7.5 12.5 3 3 6-7" />
          </svg>
          {t('id.done')}
          {firstName ? `, ${firstName}` : ''}
        </p>
        <p className="text-ink/75 text-base leading-relaxed sm:max-lg:text-center">{t('id.body')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button size="lg" href={`/verify-identity?next=${encodeURIComponent(target)}`}>
            {t('id.now')}
          </Button>
          <Button size="lg" variant="ghost" href={target}>
            {t('id.skip')}
          </Button>
        </div>
      </div>
    </AuthFrame>
  );
}
