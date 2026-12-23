'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { useUnreadCount } from '@/lib/chat/queries';
import { useDealsSummary } from '@/lib/deals/queries';
import { useStandalone } from '@/lib/pwa/use-standalone';
import { useSession } from '@/lib/session/SessionProvider';

function TabFace({
  label,
  active,
  children,
  badge,
}: {
  label: string;
  active: boolean;
  children: ReactNode;
  badge?: number;
}) {
  return (
    <>
      <span className={`relative grid size-7 place-items-center ${active ? 'text-ink' : 'text-ink/60'}`}>
        {children}
        {badge ? (
          <span className="bg-accent text-accent-fg ring-canvas absolute -top-1 -right-2 grid min-h-4 min-w-4 place-items-center rounded-full px-1 text-xs font-bold ring-2">
            {badge > 9 ? '9+' : badge}
          </span>
        ) : null}
      </span>
      <span className={active ? 'text-ink' : 'text-ink/60'}>{label}</span>
      {active && <span aria-hidden="true" className="bg-accent absolute top-0 size-[5px] rounded-full" />}
    </>
  );
}

function Tab({
  href,
  label,
  active,
  children,
  badge,
}: {
  href: string;
  label: string;
  active: boolean;
  children: ReactNode;
  badge?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className="relative flex min-w-0 flex-1 flex-col items-center gap-1 py-2 text-xs font-semibold"
    >
      <TabFace label={label} active={active} badge={badge}>
        {children}
      </TabFace>
    </Link>
  );
}

const icon =
  'size-[22px] fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.7]';

const youIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={icon}>
    <circle cx="12" cy="8.5" r="3.6" />
    <path d="M5 20c1.2-3.6 3.8-5.2 7-5.2s5.8 1.6 7 5.2" />
  </svg>
);

/**
 * The installed app only (owner, 2026-12-10: a phone website has no tab bar, its header's menu carries the
 * navigation): a bar at the bottom, where the thumb is — Home, Catalog, Lend (the raised button), Messages,
 * You (your profile, with how many deals wait for you; lit on your profile, deals, wallet, Saved and settings). Shown in `display-mode: standalone`, below lg. The bar
 * never moves.
 */
export function MobileTabBar() {
  const t = useTranslations('nav');
  const th = useTranslations('header');
  const pathname = usePathname();
  const { status, user } = useSession();
  const unread = useUnreadCount().data ?? 0;
  const standalone = useStandalone();
  const signedIn = status === 'authenticated' && !!user;
  // Counted for the You tab's mark: what waits for you in your deals.
  const summary = useDealsSummary(standalone && signedIn && user?.role !== 'ADMIN');
  const waiting = (summary.data?.renter.needsAction ?? 0) + (summary.data?.owner.needsAction ?? 0);

  if (!standalone || user?.role === 'ADMIN') return null;
  const at = (p: string) => (p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(`${p}/`));
  const youActive =
    (signedIn && at(`/u/${user.id}`)) ||
    at('/dashboard') ||
    at('/bookings') ||
    at('/wallet') ||
    at('/saved') ||
    at('/settings') ||
    at('/login');

  return (
    <>
      <nav
        aria-label={t('tabs')}
        data-tab-bar=""
        className="border-ink/15 bg-canvas rounded-float fixed inset-x-5 bottom-[max(10px,env(safe-area-inset-bottom))] z-30 flex items-stretch border px-1 lg:hidden"
      >
        <Tab href="/" label={t('home')} active={at('/')}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={icon}>
            <path d="M4 10.5 12 4l8 6.5V20H4z" />
          </svg>
        </Tab>
        <Tab href="/c" label={t('catalog')} active={at('/c') || at('/search')}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={icon}>
            <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
          </svg>
        </Tab>
        <div className="flex flex-1 items-center justify-center">
          <Link
            href={signedIn ? '/listings/new' : '/login?next=%2Flistings%2Fnew'}
            aria-label={th('lendItem')}
            className="bg-ink text-canvas -mt-6 grid size-14 place-items-center rounded-full ring-4 ring-[var(--canvas)] transition-transform active:scale-95"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
              <path
                d="M12 5v14M5 12h14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </Link>
        </div>
        <Tab
          href={signedIn ? '/messages' : '/login?next=%2Fmessages'}
          label={th('messages')}
          active={at('/messages')}
          badge={unread}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className={icon}>
            <path d="M4 5.5h16v10.5H9l-5 4z" />
          </svg>
        </Tab>
        {signedIn ? (
          <Tab href={`/u/${user.id}`} label={t('you')} active={youActive} badge={waiting}>
            {youIcon}
          </Tab>
        ) : (
          <Tab href="/login" label={th('signIn')} active={at('/login')}>
            {youIcon}
          </Tab>
        )}
      </nav>
    </>
  );
}
