'use client';

import { isErrorCode } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { ApiError, ranOutOfTime } from '@/lib/session/api-error';
import { useSession } from '@/lib/session/SessionProvider';

/** No email goes out. A visitor wanted it to get in, so they also read what still works. */
const NO_MAIL: ReadonlySet<string> = new Set(['MAIL_DAY_LIMIT', 'MAIL_UNAVAILABLE']);

/** The person-readable text for any failure: `errors.<CODE>`, a countdown for 429, INTERNAL for the unknown. */
export function useErrorText(): (error: unknown) => string {
  const t = useTranslations('errors');
  const visitor = useSession().status !== 'authenticated';
  return useCallback(
    (error: unknown) => {
      // Our server took the request and stayed silent: that is not the person's connection.
      if (!(error instanceof ApiError) || ranOutOfTime(error)) return t('INTERNAL');
      if (error.code === 'RATE_LIMITED' && error.retryAfterSeconds) {
        return t('retryIn', { seconds: error.retryAfterSeconds });
      }
      if (visitor && NO_MAIL.has(error.code)) return `${t(error.code)} ${t('otherSignIn')}`;
      return error.code === 'NETWORK' || isErrorCode(error.code) ? t(error.code) : t('INTERNAL');
    },
    [t, visitor],
  );
}
