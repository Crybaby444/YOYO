'use client';

import { useTranslations } from 'next-intl';
import { useShare } from '@/components/catalog/ShareButton';
import { useReport } from '@/components/reports/ReportButton';
import { ActionMenu } from '@/components/ui/ActionMenu';

/** The "⋯" of someone else's profile: what is needed rarely. Share it, or report the person. */
export function ProfileMoreMenu({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations('profile');
  const share = useShare(name, true);
  const report = useReport('USER', userId);
  return (
    <>
      <ActionMenu
        label={t('more')}
        triggerSize="size-11"
        actions={[
          { label: t('share'), onSelect: () => void share() },
          { label: report.label, onSelect: report.start },
        ]}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
          <circle cx="5.5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="18.5" cy="12" r="1.6" />
        </svg>
      </ActionMenu>
      {report.dialog}
    </>
  );
}
