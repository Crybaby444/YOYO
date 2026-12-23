'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useErrorText } from '@/lib/forms/error-text';

/** Another tab saved this listing first: autosave stopped; load the stored version to go on. */
export function ConflictNotice({ onReload }: { onReload(): Promise<void> }) {
  const t = useTranslations('builder.conflict');
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setBusy(true);
    setError(null);
    try {
      await onReload();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      role="alert"
      className="border-ink/15 bg-mist rounded-media text-ink flex flex-col gap-3 border p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{t('title')}</h2>
        <p className="max-w-read text-sm leading-relaxed">{t('body')}</p>
        {error && <p className="text-sm font-bold">{error}</p>}
      </div>
      <Button onClick={reload} loading={busy} className="!border-ink/15 shrink-0 !bg-black !text-[#f4f1e6]">
        {t('reload')}
      </Button>
    </section>
  );
}
