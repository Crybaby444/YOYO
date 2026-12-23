'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { CatalogError } from '@/components/catalog/CatalogError';
import { Button } from '@/components/ui/Button';

/** The catalog and its categories without an answer from the API: the search page's words, and ask again. */
export default function CatalogErrorPage({ retry }: { error: Error; retry: () => void }) {
  const t = useTranslations('catalog.error');
  // Busy until the server has answered: seconds, while the API hangs.
  const [asking, ask] = useTransition();
  return (
    <CatalogError
      title={t('title')}
      body={t('body')}
      action={
        <Button loading={asking} onClick={() => ask(retry)}>
          {t('retry')}
        </Button>
      }
    />
  );
}
