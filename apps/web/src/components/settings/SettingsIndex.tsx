'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { useRouter } from '@/i18n/navigation';
import { RequireSession } from '@/lib/session/RequireSession';
import { useSession } from '@/lib/session/SessionProvider';
import { oldAnchorTarget, sectionsFor } from './sections';
import { SettingsNav } from './SettingsNav';
import { SettingsSkeleton } from './SettingsScreen';

/** Tailwind's `lg`: from here the rail stands beside the section, so /settings has nothing of its own to show. */
const LAPTOP = '(min-width: 64rem)';

/**
 * /settings. On a phone: the list of the four sections under the account summary, each row
 * opening its section's page (Apple's settings). From lg up the rail already lists them, so the page opens
 * the first section instead (Profile; Security for an administrator). An old deep link to a group of the
 * one-page settings (`/settings#identity`) goes to the section that holds it now, at any width.
 */
export function SettingsIndex() {
  const t = useTranslations('settings');
  const router = useRouter();
  const { status, user } = useSession();
  // Known once the session is: a visitor is sent to sign in by RequireSession, not to a section.
  const first = status === 'authenticated' ? (sectionsFor(user)[0]?.href ?? null) : null;

  useEffect(() => {
    const moved = oldAnchorTarget(window.location.hash);
    if (moved) {
      router.replace(moved);
      return;
    }
    if (!first) return;
    const laptop = window.matchMedia(LAPTOP);
    const open = () => {
      if (laptop.matches) router.replace(first);
    };
    open();
    laptop.addEventListener('change', open);
    return () => laptop.removeEventListener('change', open);
  }, [router, first]);

  return (
    <>
      <div className="animate-step-in flex flex-col gap-8 sm:gap-10 lg:hidden">
        <PageHeader align="start" title={t('title')} />
        <RequireSession fallback={<SettingsSkeleton groups={1} />}>
          <SettingsNav variant="list" />
        </RequireSession>
      </div>
      {/* A laptop is on its way to the first section: hold its place with the same skeleton. */}
      <div className="hidden lg:block">
        <SettingsSkeleton />
      </div>
    </>
  );
}
