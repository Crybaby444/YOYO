'use client';

import { LOCALES, type Locale, type PublicUser } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { z } from 'zod';
import { FormError } from '@/components/auth/FormError';
import { ConsentTicks } from '@/components/auth/IdentityFields';
import { RetryAfterNotice } from '@/components/auth/RetryAfterNotice';
import { IdentityCheck } from '@/components/identity/IdentityCheck';
import { useTheme } from '@/components/theme/ThemeProvider';
import { THEME_TOGGLE_ROUND, ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useErrorText } from '@/lib/forms/error-text';
import { useApiForm } from '@/lib/forms/use-api-form';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { DataExportLink } from './DataExportLink';
import { DeleteAccount } from './DeleteAccount';
import { EmailRow } from './EmailRow';
import { SettingsRow } from './SettingsRow';
import { SettingsSection } from './SettingsSection';
import { Tick } from './Tick';
import { useReturnToAsker } from './use-return-to-asker';

/**
 * The account's language, for the site and for the emails. It saves as soon as it is chosen (PATCH /me);
 * a new language is the confirmation itself, the page comes back in it. When the page already speaks it,
 * a tick says it was saved; on a failure the choice goes back and the error says why.
 */
function LanguageRow({ user }: { user: PublicUser }) {
  const t = useTranslations('settings.account.language');
  const tLanguage = useTranslations('language');
  const pageLocale = useLocale();
  const errorText = useErrorText();
  const client = useApiClient();
  const { setUser } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const id = useId();
  const [value, setValue] = useState<Locale>(user.locale);
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | { error: string }>('idle');

  async function choose(next: string) {
    const locale = next as Locale;
    if (locale === value) return;
    const before = value;
    setValue(locale);
    setState('busy');
    try {
      const { user: saved } = await unwrap(client.PATCH('/api/v1/me', { body: { locale } }));
      setUser(saved);
      if (saved.locale !== pageLocale) {
        router.replace(`${pathname}${window.location.hash}`, { locale: saved.locale as Locale });
      } else {
        setState('saved');
      }
    } catch (failure) {
      setValue(before);
      setState({ error: errorText(failure) });
    }
  }

  const error = typeof state === 'object' ? state.error : null;
  return (
    <SettingsRow
      title={
        <label htmlFor={id} id={`${id}-label`}>
          {t('label')}
        </label>
      }
      description={
        <span className="flex flex-col">
          <span id={`${id}-hint`}>{t('hint')}</span>
          {/* Always in the tree (so "Saved" is announced), with no height or gap while it is empty. */}
          <span
            aria-live="polite"
            className="text-ink inline-flex items-center gap-1.5 font-bold [&:not(:empty)]:mt-1"
          >
            {state === 'saved' && (
              <>
                <Tick />
                {t('saved')}
              </>
            )}
          </span>
          {error && (
            <span role="alert" className="mt-1 font-bold text-[var(--danger)]">
              {error}
            </span>
          )}
        </span>
      }
    >
      <Select
        id={id}
        name="locale"
        value={value}
        disabled={state === 'busy'}
        onChange={(next) => void choose(next)}
        aria-describedby={`${id}-hint`}
        aria-invalid={error ? true : undefined}
        className="w-44"
        options={LOCALES.map((locale) => ({ value: locale, label: tLanguage(locale), lang: locale }))}
      />
    </SettingsRow>
  );
}

/**
 * The theme: "Theme: Dark" and the same toggle as in the header and the phone menu. The change
 * lands at once and is saved to the profile (useThemeChoice), so it follows the person to other devices.
 */
function ThemeRow() {
  const t = useTranslations('settings.account.theme');
  const tt = useTranslations('theme');
  const { resolved } = useTheme();
  const id = useId();
  return (
    <SettingsRow
      title={<span id={`${id}-label`}>{tt('current', { name: tt(resolved) })}</span>}
      description={<span id={`${id}-hint`}>{t('hint')}</span>}
    >
      <ThemeToggle className={THEME_TOGGLE_ROUND} iconClassName="size-5" aria-describedby={`${id}-hint`} />
    </SettingsRow>
  );
}

const Given = (messageKey: 'adult' | 'dataConsent') =>
  z.boolean().refine(Boolean, { params: { messageKey } });

/**
 * The two ticks renting and lending need (18 or older, the data consent), asked once from accounts that
 * have not given them (Google sign-ups, older accounts). Shown only while one is missing; once given, the
 * group is gone. The deal notices link here (`#consents`) and get the person back afterwards.
 */
function ConsentsSection({ user }: { user: PublicUser }) {
  const t = useTranslations('settings.account.consents');
  const client = useApiClient();
  const { setUser } = useSession();
  const toast = useToast();
  const returnToAsker = useReturnToAsker();
  const show = { adult: !user.adultConfirmed, dataConsent: !user.dataConsent };
  const schema = useMemo(
    () =>
      z.object({
        adult: show.adult ? Given('adult') : z.boolean(),
        dataConsent: show.dataConsent ? Given('dataConsent') : z.boolean(),
      }),
    [show.adult, show.dataConsent],
  );
  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError } = useApiForm(schema, {
    defaultValues: { adult: false, dataConsent: false },
    onSubmit: async ({ adult, dataConsent }) => {
      const body = {
        ...(show.adult && adult ? { adult: true as const } : {}),
        ...(show.dataConsent && dataConsent ? { dataConsent: true as const } : {}),
      };
      const { user: saved } = await unwrap(client.PATCH('/api/v1/me', { body }));
      // The group leaves with the last missing tick, so the toast is the only place left to say it.
      toast.show(t('saved'));
      setUser(saved);
      returnToAsker(saved);
    },
  });

  return (
    <SettingsSection id="consents" title={t('title')} intro={t('intro')}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="empty:hidden">
          <FormError message={formError} />
          <RetryAfterNotice seconds={retryInSeconds} />
        </div>
        <ConsentTicks
          show={show}
          adult={{ input: form.register('adult'), error: fieldError('adult') }}
          dataConsent={{ input: form.register('dataConsent'), error: fieldError('dataConsent') }}
        />
        <Button type="submit" loading={busy} disabled={disabled} className="self-start">
          {t('save')}
        </Button>
      </form>
    </SettingsSection>
  );
}

/**
 * Settings → Account: the account itself, not what others see. Email, language and theme first, the
 * two consent ticks while one is missing, the identity check (`#identity`), a copy of your data, and at the
 * very bottom, apart in a danger sheet, deleting the account.
 */
export function AccountSettings({ user }: { user: PublicUser }) {
  const t = useTranslations('settings.account');
  const ti = useTranslations('identityCheck');
  const ts = useTranslations('settings.security');

  return (
    <div className="stack-sheets">
      <SettingsSection id="email" title={t('basics')} rows>
        <EmailRow user={user} />
        <LanguageRow user={user} />
        <ThemeRow />
      </SettingsSection>
      {(!user.adultConfirmed || !user.dataConsent) && <ConsentsSection user={user} />}
      <SettingsSection id="identity" title={ti('title')} intro={ti('intro')}>
        <IdentityCheck />
      </SettingsSection>
      <SettingsSection id="data" title={ts('data.title')} rows>
        <SettingsRow title={t('data.title')} description={t('data.description')}>
          <DataExportLink />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection id="danger" title={t('danger.title')} tone="danger" rows>
        <SettingsRow title={t('danger.leave')} description={ts('delete.intro')}>
          <DeleteAccount hasPassword={user.hasPassword} />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
