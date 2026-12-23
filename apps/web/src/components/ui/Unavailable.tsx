'use client';

import { useTranslations } from 'next-intl';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

/** Part of a page the API did not give: the error page's own words on a quiet sheet, with "Try again". */
export function Unavailable({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('error');
  return (
    <div role="alert">
      <EmptyState
        title={t('title')}
        body={t('body')}
        // Not the empty tray: we do not know that there is nothing. The form errors' "!", as tall as the tray.
        icon={<path d="M12 4.5V14M12 19v.5" />}
        action={
          <Button variant="ghost" onClick={onRetry}>
            {t('retry')}
          </Button>
        }
      />
    </div>
  );
}
