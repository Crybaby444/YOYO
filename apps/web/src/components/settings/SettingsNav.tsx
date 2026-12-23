'use client';

import type { PublicUser } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { initials } from '@/components/layout/UserMenu';
import { Link, usePathname } from '@/i18n/navigation';
import { useSession } from '@/lib/session/SessionProvider';
import { publicNameOf, sectionsFor, type SettingsSectionKey } from './sections';
import { SettingsRow } from './SettingsRow';

const ICON =
  'size-5 fill-none stroke-current [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round]';

/** One line drawing per section, the same weight as the menus' icons. */
export const SECTION_ICONS: Record<SettingsSectionKey, ReactNode> = {
  profile: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={ICON}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c1.2-3.4 3.9-5 7-5s5.8 1.6 7 5" />
    </svg>
  ),
  account: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={ICON}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <circle cx="9" cy="11" r="2" />
      <path d="M6 15.5c.6-1.3 1.6-2 3-2s2.4.7 3 2M14.5 10h3M14.5 13h3" />
    </svg>
  ),
  security: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={ICON}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2" />
    </svg>
  ),
  notifications: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={ICON}>
      <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5l1.5-1.5ZM10 20.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  ),
};

/** The person the settings belong to: a cream monogram with an ink ring, the public name, the email. */
export function AccountSummary({ user, size = 'md' }: { user: PublicUser; size?: 'md' | 'lg' }) {
  const name = publicNameOf(user);
  return (
    <div data-testid="settings-summary" className="flex min-w-0 items-center gap-3.5">
      <span
        aria-hidden="true"
        className={`bg-canvas text-ink ring-ink grid shrink-0 place-items-center rounded-full font-bold tracking-[0.03em] ring-[1.5px] ${
          size === 'lg' ? 'size-14 text-lg' : 'size-12 text-base'
        }`}
      >
        {initials(user.name)}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-lg leading-tight font-bold" title={name}>
          {name}
        </span>
        <span className="text-ink/70 truncate text-sm" title={user.email}>
          {user.email}
        </span>
      </span>
    </div>
  );
}

function SummarySkeleton() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3.5">
      <span className="bg-ink/10 size-12 shrink-0 animate-pulse rounded-full" />
      <span className="flex flex-1 flex-col gap-2">
        <span className="bg-ink/10 rounded-pill h-4 w-32 animate-pulse" />
        <span className="bg-ink/10 rounded-pill h-3 w-44 animate-pulse" />
      </span>
    </div>
  );
}

/**
 * The settings' navigation.
 *
 * `rail` (laptop, beside the open section): the account summary on top, then the four sections as a plain
 * list, the open one filled ink. `list` (the phone's /settings): the same summary in a quiet sheet and the
 * sections as rows with a line on each and a chevron; each opens its own page with a way back.
 */
export function SettingsNav({ variant }: { variant: 'rail' | 'list' }) {
  const t = useTranslations('settings');
  const pathname = usePathname();
  const { user } = useSession();
  const sections = sectionsFor(user);

  if (variant === 'list') {
    return (
      <div className="flex flex-col gap-6">
        <div className="sheet border-ink/15 rounded-media border p-4 sm:p-5">
          {user ? <AccountSummary user={user} size="lg" /> : <SummarySkeleton />}
        </div>
        <nav aria-label={t('title')} className="sheet border-ink/15 rounded-media overflow-hidden border">
          <ul className="divide-ink/10 divide-y">
            {sections.map(({ key, href }) => (
              <SettingsRow
                key={key}
                href={href}
                current={pathname === href}
                icon={SECTION_ICONS[key]}
                title={t(`nav.${key}.label`)}
                description={t(`nav.${key}.description`)}
              />
            ))}
          </ul>
        </nav>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="border-ink/10 border-b px-2 pb-6">
        {user ? <AccountSummary user={user} /> : <SummarySkeleton />}
      </div>
      <nav aria-label={t('title')}>
        <ul className="flex flex-col gap-1">
          {sections.map(({ key, href }) => {
            const active = pathname === href;
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-pill ease-yoyo flex min-h-11 items-center gap-3 px-4 font-bold transition-[background-color,color,transform] duration-200 active:scale-[0.98] ${
                    active ? 'bg-accent text-accent-fg' : 'hover:bg-ink/[0.06] text-ink/80 hover:text-ink'
                  }`}
                >
                  {SECTION_ICONS[key]}
                  {t(`nav.${key}.label`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
