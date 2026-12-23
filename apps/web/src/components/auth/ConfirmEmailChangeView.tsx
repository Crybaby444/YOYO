'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { useErrorText } from '@/lib/forms/error-text';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { AuthCard } from './AuthCard';
import { CheckingLink } from './CheckingLink';
import { useEmailLink } from './use-email-link';

const SETTINGS = '/settings/account';

const isTaken = (error: unknown) => error instanceof ApiError && error.code === 'AUTH_EMAIL_TAKEN';

/**
 * /confirm-email-change?token=…, opened from the new mailbox: the account moves to that address. It is often
 * another browser than the one that asked, so the way on is the settings or, signed out, the sign-in page.
 */
export function ConfirmEmailChangeView({ token }: { token: string | null }) {
  const t = useTranslations('auth.changeEmail');
  const errorText = useErrorText();
  const client = useApiClient();
  const { status } = useSession();
  const { state, retry } = useEmailLink(token, (link) =>
    unwrap(client.POST('/api/v1/auth/confirm-email-change', { body: { token: link } })),
  );

  if (state.kind === 'checking') return <CheckingLink title={t('title')} text={t('checking')} />;

  const onward =
    status === 'authenticated' ? (
      <Button href={SETTINGS} size="lg">
        {t('settings')}
      </Button>
    ) : (
      <Button href={`/login?next=${encodeURIComponent(SETTINGS)}`} size="lg">
        {t('signIn')}
      </Button>
    );

  if (state.kind === 'done') {
    return (
      <AuthCard title={t('done.title')} subtitle={t('done.body', { email: state.result.email })} focusTitle>
        {onward}
      </AuthCard>
    );
  }

  if (state.kind === 'failed' && !isTaken(state.error)) {
    return (
      <AuthCard title={t('title')} subtitle={errorText(state.error)} focusTitle>
        <Button size="lg" onClick={retry}>
          {t('retry')}
        </Button>
      </AuthCard>
    );
  }

  const problem = state.kind === 'failed' ? 'taken' : state.problem;
  return (
    <AuthCard title={t(`${problem}.title`)} subtitle={t(`${problem}.body`)} focusTitle={token !== null}>
      {onward}
    </AuthCard>
  );
}
