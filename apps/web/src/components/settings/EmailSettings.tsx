'use client';

import { EMAIL_TOPICS, type EmailTopic } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { FormError } from '@/components/auth/FormError';
import { Button } from '@/components/ui/Button';
import { useEmailPreferences, useSaveEmailPreferences } from '@/lib/notifications/queries';
import { SavedTick } from './SavedTick';
import { SettingsRow } from './SettingsRow';
import { SettingsSection } from './SettingsSection';

/** How long a row's "Saved" stays before it fades back to just the switch. */
const SAVED_MS = 2400;

type RowState = 'saving' | 'saved' | 'failed';

/**
 * Settings → Notifications (spec §4.7): one switch per email topic, on unless turned off, saved
 * the moment it flips. The answer shows on that row: a tick and "Saved", or the switch flips back with an
 * error and "Try again". Saves go one after another, each with the whole wish list as it stands, so two quick
 * flips cannot overtake each other. A second group says what is not a switch: the bell keeps everything, and
 * sign-in and security mail always comes.
 */
export function EmailSettings() {
  const t = useTranslations('notifications.email');
  const prefs = useEmailPreferences();
  const save = useSaveEmailPreferences();
  // What the person wants now (the switches show this), ahead of the server while a save is on its way.
  const [wanted, setWanted] = useState<EmailTopic[] | null>(null);
  const [rows, setRows] = useState<Partial<Record<EmailTopic, RowState>>>({});
  const wantedRef = useRef<EmailTopic[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timers = useRef<Partial<Record<EmailTopic, ReturnType<typeof setTimeout>>>>({});

  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach(clearTimeout);
  }, []);

  const off = wanted ?? prefs.data?.off ?? [];

  function mark(topic: EmailTopic, state: RowState | null) {
    clearTimeout(timers.current[topic]);
    setRows((now) => {
      const next = { ...now };
      if (state) next[topic] = state;
      else delete next[topic];
      return next;
    });
    if (state === 'saved') timers.current[topic] = setTimeout(() => mark(topic, null), SAVED_MS);
  }

  function setOff(next: EmailTopic[]) {
    wantedRef.current = next;
    setWanted(next);
  }

  function flip(topic: EmailTopic) {
    const before = wanted ?? prefs.data?.off ?? [];
    setOff(before.includes(topic) ? before.filter((x) => x !== topic) : [...before, topic]);
    mark(topic, 'saving');
    queue.current = queue.current.then(() =>
      save.mutateAsync({ off: wantedRef.current }).then(
        () => mark(topic, 'saved'),
        () => {
          // Only this topic goes back; another row's change may have been saved since.
          const now = wantedRef.current;
          const wasOff = before.includes(topic);
          setOff(wasOff ? [...now.filter((x) => x !== topic), topic] : now.filter((x) => x !== topic));
          mark(topic, 'failed');
        },
      ),
    );
  }

  if (prefs.isPending) {
    return (
      <SettingsSection title={t('title')} intro={t('intro')} rows>
        {EMAIL_TOPICS.map((topic) => (
          <SkeletonRow key={topic} />
        ))}
      </SettingsSection>
    );
  }

  if (prefs.isError) {
    return (
      <SettingsSection title={t('title')} intro={t('intro')}>
        <FormError message={t('loadFailed')} />
        <Button
          variant="ghost"
          onClick={() => void prefs.refetch()}
          loading={prefs.isFetching}
          className="self-start"
        >
          {t('retry')}
        </Button>
      </SettingsSection>
    );
  }

  return (
    <div className="stack-sheets">
      <SettingsSection title={t('title')} intro={t('intro')} rows>
        {EMAIL_TOPICS.map((topic) => {
          const state = rows[topic];
          const errorId = `email-${topic}-error`;
          return (
            <SettingsRow
              key={topic}
              title={<span id={`email-${topic}`}>{t(topic)}</span>}
              description={
                <>
                  <span id={`email-${topic}-hint`}>{t(`${topic}_hint`)}</span>
                  {state === 'failed' && (
                    <span
                      id={errorId}
                      role="alert"
                      className="text-ink mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold"
                    >
                      <span className="inline-flex items-start gap-1.5">
                        {/* The one red is the mark; the words stay ink so they read on the sheet (AA). */}
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          className="mt-px size-4 shrink-0 text-[var(--danger)]"
                        >
                          <circle cx="12" cy="12" r="10" fill="currentColor" />
                          <path
                            d="M12 7v6M12 16.5v.5"
                            stroke="#f4f1e6"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                          />
                        </svg>
                        {t('failed')}
                      </span>
                      <button
                        type="button"
                        onClick={() => flip(topic)}
                        className="text-ink rounded-pill -mx-1.5 min-h-11 px-1.5 underline underline-offset-4 hover:no-underline sm:min-h-8"
                      >
                        {t('retry')}
                      </button>
                    </span>
                  )}
                </>
              }
            >
              <span role="status" className="me-1 text-sm font-semibold">
                {state === 'saved' && <SavedTick>{t('saved')}</SavedTick>}
              </span>
              <Switch
                on={!off.includes(topic)}
                busy={state === 'saving'}
                labelledBy={`email-${topic}`}
                describedBy={`email-${topic}-hint${state === 'failed' ? ` ${errorId}` : ''}`}
                onFlip={() => flip(topic)}
              />
            </SettingsRow>
          );
        })}
      </SettingsSection>
      <SettingsSection title={t('alwaysTitle')} intro={t('alwaysIntro')} rows>
        <SettingsRow title={t('bell')} description={t('bell_hint')} />
        <SettingsRow title={t('account')} description={t('account_hint')} />
      </SettingsSection>
    </div>
  );
}

/** An on/off switch: the knob slides, ink when on. Busy keeps it still while its save is on its way. */
function Switch({
  on,
  busy,
  labelledBy,
  describedBy,
  onFlip,
}: {
  on: boolean;
  busy: boolean;
  labelledBy: string;
  describedBy: string;
  onFlip(): void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-busy={busy || undefined}
      onClick={() => {
        if (!busy) onFlip();
      }}
      className={`ease-yoyo relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 aria-busy:cursor-progress max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-2.5 ${on ? 'bg-ink border-ink' : 'bg-surface border-ink/40'}`}
    >
      <span
        aria-hidden="true"
        className={`ease-yoyo inline-block size-5 rounded-full transition-transform duration-200 ${on ? 'bg-canvas translate-x-6' : 'bg-ink/60 translate-x-1'}`}
      />
    </button>
  );
}

/** A row's shape while the choices load. */
function SkeletonRow() {
  return (
    <li
      aria-hidden="true"
      data-skeleton-row=""
      className="flex min-h-16 items-center gap-4 px-4 py-3.5 sm:px-5"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="bg-ink/10 rounded-pill block h-3.5 w-32 max-w-full animate-pulse" />
        <span className="bg-ink/10 rounded-pill block h-3 w-64 max-w-full animate-pulse opacity-70" />
      </span>
      <span className="bg-ink/10 block h-7 w-12 shrink-0 animate-pulse rounded-full" />
    </li>
  );
}
