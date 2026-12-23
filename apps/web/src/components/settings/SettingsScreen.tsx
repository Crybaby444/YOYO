'use client';

import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Link } from '@/i18n/navigation';
import { RequireSession } from '@/lib/session/RequireSession';
import { useSession } from '@/lib/session/SessionProvider';
import { AccountSettings } from './AccountSettings';
import { EmailSettings } from './EmailSettings';
import { ProfileForm } from './ProfileForm';
import type { SettingsSectionKey } from './sections';
import { SecuritySettings } from './SecuritySettings';

/** A pulsing bar of the skeleton (still with reduced motion: globals.css stops every animation). */
function Bar({ className }: { className: string }) {
  return <span className={`bg-ink/10 rounded-pill block animate-pulse ${className}`} />;
}

/** While the session is checked: a group label and rows shaped like the settings, not grey slabs. */
export function SettingsSkeleton({ groups = 2 }: { groups?: number }) {
  return (
    <div aria-hidden="true" className="stack-sheets">
      {Array.from({ length: groups }, (_, g) => (
        <div key={g} className="flex flex-col gap-3">
          <Bar className="h-3.5 w-28 sm:ms-1" />
          <div className="sheet border-ink/15 rounded-media divide-ink/10 divide-y overflow-hidden border">
            {Array.from({ length: 3 }, (_, r) => (
              <div
                key={r}
                data-skeleton-row=""
                className="flex min-h-16 items-center gap-4 px-4 py-3.5 sm:px-5"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-2">
                  <Bar className={`h-3.5 max-w-full ${r % 2 ? 'w-40' : 'w-28'}`} />
                  <Bar className={`h-3 max-w-full opacity-70 ${r % 2 ? 'w-52' : 'w-64'}`} />
                </span>
                <Bar className="h-9 w-16 shrink-0 sm:w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** "← Settings": back to the phone's list of sections. A laptop has the rail beside, so it is hidden there. */
function BackToSettings() {
  const t = useTranslations('settings');
  return (
    <Link
      href="/settings"
      className="text-ink/75 hover:text-ink rounded-pill -ms-2 inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-bold transition-colors lg:hidden"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-4 fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d="M15 6l-6 6 6 6" />
      </svg>
      {t('title')}
    </Link>
  );
}

/** Scrolls to `#identity` (or another group) once the section has rendered after the session check. */
function useScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ block: 'start' }),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
}

function ProfileSection() {
  const { user } = useSession();
  return user ? <ProfileForm key={user.id} user={user} /> : null;
}

function AccountSection() {
  const { user } = useSession();
  useScrollToHash();
  return user ? <AccountSettings user={user} /> : null;
}

function SecuritySection() {
  const { user } = useSession();
  return user ? <SecuritySettings user={user} /> : null;
}

const CONTENT: Record<SettingsSectionKey, () => ReactNode> = {
  profile: () => <ProfileSection />,
  account: () => <AccountSection />,
  security: () => <SecuritySection />,
  notifications: () => <EmailSettings />,
};

/**
 * One section of the settings: on a phone a way back to the list, then the section's name as
 * the page's only heading, then its groups. The heading shows at once; the groups wait for the session behind
 * rows of skeleton (RequireSession sends a visitor to sign in).
 */
export function SettingsScreen({ section }: { section: SettingsSectionKey }) {
  const t = useTranslations('settings');
  const Content = CONTENT[section];
  return (
    <div className="animate-step-in flex flex-col gap-8 sm:gap-10">
      <PageHeader align="start" crumbs={<BackToSettings />} title={t(`nav.${section}.label`)} />
      <RequireSession fallback={<SettingsSkeleton />}>
        <Content />
      </RequireSession>
    </div>
  );
}
