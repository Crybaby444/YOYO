'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { SavedTick } from './SavedTick';

export type SaveBarState = 'hidden' | 'dirty' | 'saved';

/**
 * The bar of a form that saves as a whole: it floats at the bottom of the form's column while
 * there is something to save ("Unsaved changes · Discard · Save"), says "Saved" in the same place for a moment
 * after saving, and is gone otherwise. It sits inside the <form>, so Save submits it and Enter in a field does
 * too. A failure of the whole form (`error`) is said in the bar, where the eye is after pressing Save.
 */
export function SaveBar({
  state,
  busy,
  canSave,
  onDiscard,
  error,
}: {
  state: SaveBarState;
  busy: boolean;
  /** False while a field is invalid, a username is taken or a rate limit is counting down. */
  canSave: boolean;
  onDiscard(): void;
  error?: ReactNode;
}) {
  const t = useTranslations('settings.saveBar');
  if (state === 'hidden') return <div data-save-bar="hidden" hidden />;
  return (
    <div data-save-bar={state} className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-20">
      <div className="border-ink bg-surface rounded-float animate-step-in flex flex-col gap-3 border p-2 ps-5">
        {error}
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <p role="status" className="min-w-0 flex-1 basis-40 py-1 text-sm font-bold">
            {state === 'saved' ? <SavedTick>{t('saved')}</SavedTick> : t('unsaved')}
          </p>
          {state === 'dirty' && (
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" onClick={onDiscard} disabled={busy}>
                {t('discard')}
              </Button>
              <Button type="submit" loading={busy} disabled={!canSave}>
                {t('save')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
