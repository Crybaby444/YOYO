'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { useErrorText } from '@/lib/forms/error-text';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { AuthCard } from './AuthCard';
import { CheckingLink } from './CheckingLink';
import { RetryAfterNotice } from './RetryAfterNotice';
import { useEmailLink } from './use-email-link';
import { useResendVerification } from './use-resend-verification';

/** /verify-email?token=…: confirms the email once on opening and says how it went. */
export function VerifyEmailView({ token }: { token: string | null }) {
  const t = useTranslations('auth.verify');
  const errorText = useErrorText();
  const client = useApiClient();
  const { status, user } = useSession();
  const { state, retry } = useEmailLink(token, (link) =>
    unwrap(client.POST('/api/v1/auth/verify-email', { body: { token: link } })),
  );

  if (state.kind === 'checking') return <CheckingLink title={t('title')} text={t('checking')} />;

  if (state.kind === 'done') {
    return (
      <AuthCard title={t('done.title')} subtitle={t('done.body')} focusTitle>
        <Button href="/" size="lg">
          {t('continue')}
        </Button>
      </AuthCard>
    );
  }

  if (state.kind === 'failed') {
    return (
      <AuthCard title={t('title')} subtitle={errorText(state.error)} focusTitle>
        <Button size="lg" onClick={retry}>
          {t('retry')}
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t(`${state.problem}.title`)}
      subtitle={t(`${state.problem}.body`)}
      focusTitle={token !== null}
    >
      {status === 'authenticated' && user && !user.emailVerified ? (
        <ResendAction />
      ) : status === 'authenticated' ? (
        <Button href="/" size="lg">
          {t('continue')}
        </Button>
      ) : (
        <Button href="/login" size="lg">
          {t('signIn')}
        </Button>
      )}
    </AuthCard>
  );
}

function ResendAction() {
  const t = useTranslations('auth.verify');
  const { resend, busy, retryInSeconds } = useResendVerification();
  return (
    <div className="flex flex-col gap-4">
      <RetryAfterNotice seconds={retryInSeconds} />
      <Button size="lg" onClick={resend} loading={busy} disabled={retryInSeconds > 0}>
        {t('resend')}
      </Button>
    </div>
  );
}
