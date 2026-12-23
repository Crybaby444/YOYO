'use client';

import { useTranslations } from 'next-intl';

/** "Download my data": the API answers with a JSON file (Content-Disposition: attachment), GDPR access and portability. */
export function DataExportLink() {
  const t = useTranslations('settings.security');
  return (
    <a
      href="/api/v1/me/export"
      download
      className="rounded-pill border-ink bg-surface text-ink hover:bg-ink/[0.06] inline-flex min-h-11 items-center gap-2 self-start border px-5 py-2 text-center text-sm font-bold tracking-[0.03em] uppercase transition-colors duration-150"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" />
      </svg>
      {t('data.download')}
    </a>
  );
}
