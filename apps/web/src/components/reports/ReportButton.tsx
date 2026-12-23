'use client';

import { useMutation } from '@tanstack/react-query';
import { REPORT_REASONS, type ReportReason, type ReportTarget } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TEXTAREA_CLASS } from '@/components/ui/inputs';
import { usePathname, useRouter } from '@/i18n/navigation';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';

/**
 * Reporting something (spec §5) from any control: its label, what starts it and the dialog to render beside
 * it. A visitor signs in first; while the session is still being read a press waits for it (audit 2026-11-26:
 * a quick click sent a signed-in person to the sign-in page).
 */
export function useReport(target: ReportTarget, id: string) {
  const t = useTranslations('report');
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return {
    label: t(target === 'LISTING' ? 'listing' : target === 'USER' ? 'user' : 'message'),
    start: () => {
      if (status === 'authenticated') setOpen(true);
      else if (status === 'anonymous') router.push(`/login?next=${encodeURIComponent(pathname)}`);
    },
    dialog: <ReportDialog target={target} id={id} open={open} onClose={() => setOpen(false)} />,
  };
}

/** "Report this …": a quiet text button that opens the dialog. */
export function ReportButton({
  target,
  id,
  ownerId,
  className = '',
}: {
  target: ReportTarget;
  id: string;
  /** Hidden for this person (their own item or profile). */ ownerId?: string;
  className?: string;
}) {
  const { user } = useSession();
  const report = useReport(target, id);
  if (ownerId && user?.id === ownerId) return null;
  return (
    <>
      <button
        type="button"
        onClick={report.start}
        className={`text-ink/70 hover:text-ink inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline decoration-1 underline-offset-4 sm:min-h-9 ${className}`}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-4 fill-none stroke-current [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="M5 21V4m0 0h11l-2 4 2 4H5" />
        </svg>
        {report.label}
      </button>
      {report.dialog}
    </>
  );
}

/** The reasons and a few words, then thanks. Repeating a report says it is already being looked at. */
function ReportDialog({
  target,
  id,
  open,
  onClose,
}: {
  target: ReportTarget;
  id: string;
  open: boolean;
  onClose(): void;
}) {
  const t = useTranslations('report');
  const client = useApiClient();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const noteId = useId();
  const send = useMutation({
    mutationFn: async () => {
      await unwrap(
        client.POST('/api/v1/reports', { body: { target, id, reason: reason!, note: note.trim() } }),
      );
    },
  });
  const already = send.error instanceof ApiError && send.error.details?.['why'] === 'ALREADY_REPORTED';
  const ready = reason !== null && (reason !== 'OTHER' || note.trim().length >= 5);
  return (
    <Dialog open={open} onClose={onClose} title={t('title')}>
      {send.isSuccess || already ? (
        <div className="flex flex-col gap-5">
          <p role="status" className="text-lg leading-relaxed">
            {already ? t('already') : t('sent')}
          </p>
          <Button className="self-start" onClick={onClose}>
            {t('close')}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready) send.mutate();
          }}
        >
          <p className="leading-relaxed">{t('intro')}</p>
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{t('title')}</legend>
            {REPORT_REASONS.map((r) => (
              <label
                key={r}
                className={`rounded-media flex min-h-11 cursor-pointer items-center gap-3 border px-4 py-2.5 ${reason === r ? 'border-ink font-semibold' : 'border-ink/20'}`}
              >
                <input
                  type="radio"
                  name="reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="size-4 accent-[var(--ink)]"
                />
                {t(`reason.${r}`)}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-2">
            <label htmlFor={noteId} className="text-sm font-semibold">
              {t('note')}
            </label>
            <textarea
              id={noteId}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              aria-describedby={`${noteId}-hint`}
              className={TEXTAREA_CLASS}
            />
            <span id={`${noteId}-hint`} className="text-ink/70 text-sm">
              {t('noteHint')}
            </span>
          </div>
          {send.isError && (
            <p role="alert" className="font-semibold">
              {t('failed')}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={!ready} loading={send.isPending}>
              {t('send')}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
