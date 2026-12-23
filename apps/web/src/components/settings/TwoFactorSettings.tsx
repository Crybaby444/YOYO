'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { FormError } from '@/components/auth/FormError';
import { Button } from '@/components/ui/Button';
import { INPUT_CLASS } from '@/components/ui/inputs';
import { useToast } from '@/components/ui/Toast';
import { useErrorText } from '@/lib/forms/error-text';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';

const KEY = ['me', 'two-factor'] as const;

/** The address is not confirmed yet: the API refuses to switch this on (it might not be theirs). */
const needsEmail = (error: unknown) =>
  error instanceof ApiError && error.details?.['why'] === 'EMAIL_NOT_CONFIRMED';

/** The otpauth:// link as an SVG QR code (the library loads only when someone sets this up). */
function useQrSvg(uri: string | null): string | null {
  const [svg, setSvg] = useState<{ uri: string; svg: string } | null>(null);
  useEffect(() => {
    if (!uri) return;
    let live = true;
    void import('qrcode').then((qr) =>
      qr
        .toString(uri, {
          type: 'svg',
          margin: 0,
          errorCorrectionLevel: 'M',
          color: { dark: '#0a0b0e', light: '#f4f1e6' },
        })
        .then((text) => {
          if (live) setSvg({ uri, svg: text });
        }),
    );
    return () => {
      live = false;
    };
  }, [uri]);
  return uri && svg?.uri === uri ? svg.svg : null;
}

function CodeInput({ value, onChange, label }: { value: string; onChange(v: string): void; label: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={6}
        className={`${INPUT_CLASS} max-w-[12rem] font-mono text-2xl tracking-[0.4em]`}
      />
    </div>
  );
}

/**
 * Where two-step sign-in stands, as one settings row: "Authenticator app" with an Off / On pill (filled ink
 * when on, so the words and the fill both say it) and one line on what that means; the action sits right.
 */
function State({ on = false, hint, children }: { on?: boolean; hint: string; children?: ReactNode }) {
  const t = useTranslations('twoFactor');
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <p className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="leading-snug font-bold">{t('appTitle')}</span>
          <span
            className={`rounded-pill inline-flex min-h-6 items-center border px-2.5 text-xs font-bold tracking-[0.03em] uppercase ${on ? 'border-ink bg-ink text-canvas' : 'border-ink/40 text-ink/75'}`}
          >
            {on ? t('onTitle') : t('offTitle')}
          </span>
        </span>
        <span className="text-ink/70 text-sm leading-snug">{hint}</span>
      </p>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

/** While the state is asked: the row's shape, not a grey slab. */
function StateSkeleton() {
  return (
    <div aria-hidden="true" data-skeleton-row="" className="flex items-center gap-4">
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="bg-ink/10 rounded-pill block h-3.5 w-40 max-w-full animate-pulse" />
        <span className="bg-ink/10 rounded-pill block h-3 w-full max-w-72 animate-pulse opacity-70" />
      </span>
      <span className="bg-ink/10 rounded-pill block h-10 w-24 shrink-0 animate-pulse" />
    </div>
  );
}

/**
 * Two-step sign-in (TOTP) for the signed-in person: off → scan the QR code (or type the key) → enter a code
 * to turn it on; on → a current code turns it off. Used in Settings → Security and in the admin panel.
 */
export function TwoFactorSettings({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations('twoFactor');
  const client = useApiClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorText = useErrorText();
  const status = useQuery({
    queryKey: KEY,
    queryFn: async () => unwrap(client.GET('/api/v1/me/two-factor')),
  });
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState('');
  const qr = useQrSvg(setup?.uri ?? null);

  const start = useMutation({
    mutationFn: async () => unwrap(client.POST('/api/v1/me/two-factor/setup')),
    onSuccess: (s) => setSetup(s),
  });
  const enable = useMutation({
    mutationFn: async () => unwrap(client.POST('/api/v1/me/two-factor/enable', { body: { code } })),
    onSuccess: (s) => {
      queryClient.setQueryData(KEY, s);
      setSetup(null);
      setCode('');
      toast.show(t('turnedOn'));
    },
  });
  const disable = useMutation({
    mutationFn: async () => unwrap(client.POST('/api/v1/me/two-factor/disable', { body: { code } })),
    onSuccess: (s) => {
      queryClient.setQueryData(KEY, s);
      setCode('');
      toast.show(t('turnedOff'));
    },
  });

  if (!hasPassword) return <p className="max-w-read leading-relaxed">{t('needPassword')}</p>;
  if (status.isPending) return <StateSkeleton />;
  if (status.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <FormError message={errorText(status.error)} />
        <Button variant="ghost" onClick={() => void status.refetch()} loading={status.isFetching}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  if (status.data.enabled) {
    return (
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 6) disable.mutate();
        }}
      >
        <State on hint={t('onHint')} />
        <div className="border-ink/10 flex flex-col gap-4 border-t pt-5">
          <FormError message={disable.error ? errorText(disable.error) : null} />
          <div className="flex flex-wrap items-end gap-3">
            <CodeInput value={code} onChange={setCode} label={t('codeToTurnOff')} />
            <Button
              type="submit"
              variant="ghost"
              size="lg"
              loading={disable.isPending}
              disabled={code.length !== 6}
            >
              {t('turnOff')}
            </Button>
          </div>
        </div>
      </form>
    );
  }

  if (!setup) {
    return (
      <div className="flex flex-col gap-4">
        <State hint={t('offHint')}>
          <Button onClick={() => start.mutate()} loading={start.isPending}>
            {t('turnOn')}
          </Button>
        </State>
        <FormError
          message={start.error ? (needsEmail(start.error) ? t('needEmail') : errorText(start.error)) : null}
        />
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) enable.mutate();
      }}
    >
      <State hint={t('setupHint')} />
      <ol className="border-ink/10 flex list-decimal flex-col gap-2 border-t pt-5 pl-5 leading-relaxed">
        <li>{t('step1')}</li>
        <li>{t('step2')}</li>
        <li>{t('step3')}</li>
      </ol>
      <div className="flex flex-wrap items-center gap-6">
        <div className="rounded-media grid size-44 shrink-0 place-items-center border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] bg-[var(--canvas)] p-3">
          {qr ? (
            <div
              role="img"
              aria-label={t('qrLabel')}
              className="size-full [&>svg]:size-full"
              dangerouslySetInnerHTML={{ __html: qr }}
            />
          ) : (
            <div aria-busy="true" className="bg-ink/10 rounded-tile size-full" />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-ink/75 text-sm">{t('keyLabel')}</p>
          <code className="border-ink/15 rounded-tile border px-3 py-2 font-mono text-base font-semibold tracking-[0.08em] [overflow-wrap:anywhere] select-all">
            {setup.secret.match(/.{1,4}/g)?.join(' ')}
          </code>
        </div>
      </div>
      <FormError message={enable.error ? errorText(enable.error) : null} />
      <CodeInput value={code} onChange={setCode} label={t('codeToTurnOn')} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={enable.isPending} disabled={code.length !== 6}>
          {t('confirm')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setSetup(null);
            setCode('');
          }}
        >
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
