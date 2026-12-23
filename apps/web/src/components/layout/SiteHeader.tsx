'use client';

import { HOME_COUNTRY, type Country } from '@yoyo/shared';
import { CountryPicker } from './CountryPicker';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { Mark } from '@/components/brand/Mark';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { MENU_PILL, MENU_PILL_GROUPED } from '@/components/ui/use-menu-button';
import { Wordmark } from '@/components/ui/Wordmark';
import { Link, usePathname } from '@/i18n/navigation';
import { useBadges } from '@/lib/badges/queries';
import { useUnreadCount } from '@/lib/chat/queries';
import { useHideOnScroll } from '@/lib/motion/use-hide-on-scroll';
import { useSession } from '@/lib/session/SessionProvider';
import { MobileTabBar } from './MobileTabBar';
import { NavPills } from './NavPills';
import { PhoneMenu, type MenuCounts } from './PhoneMenu';
import { PhoneSearch, SearchField } from './SearchField';
import { UserMenu } from './UserMenu';

const ROUND =
  'border-ink/15 hover:border-ink/50 bg-surface text-ink rounded-pill ease-yoyo relative inline-grid size-10 shrink-0 place-items-center border transition-[transform,border-color] duration-200 hover:-translate-y-0.5';

function MessagesLink() {
  const t = useTranslations('header');
  const unread = useUnreadCount().data ?? 0;
  return (
    <Link href="/messages" className={ROUND}>
      {/* In words, not an aria-label: the badge stops at "9+" and the name must hold what is seen (WCAG 2.5.3). */}
      <span className="sr-only">{unread > 0 ? t('messagesUnread', { count: unread }) : t('messages')}</span>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-[18px] fill-none stroke-current [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d="M4 5.5h16v10.5H9l-5 4z" />
      </svg>
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="bg-accent text-accent-fg ring-canvas absolute -top-1 -right-1 grid min-h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ring-2"
        >
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );
}

const NO_COUNTS: MenuCounts = { messages: 0, notifications: 0, deals: 0 };

/**
 * The navigation (owner, 2026-11-16: not a table, adaptive, our concept; Claude Design `Header*`, 2026-12-10).
 * A capsule that floats over the page; like a yo-yo it goes away while you scroll down and comes back when you
 * scroll up (and at once when the keyboard reaches it).
 * On a computer: the mark and Catalog with an accent dot under it on its pages, the search as a
 * wide field filling the middle, the country, the language and the theme in one group, then signing in, or lending,
 * messages, notifications and the account.
 * On a phone, visitors and signed-in alike (owner): the mark, a round search, the black "+ Lend an item"
 * pill (a round plus under 390px) and the menu, which holds everything else; signed in, the menu carries one
 * count (unread messages + unread notifications + deals waiting). No tab bar on the website: that is only for
 * the installed app (MobileTabBar).
 */
export function SiteHeader({ country = HOME_COUNTRY }: { country?: Country }) {
  const t = useTranslations('header');
  const tn = useTranslations('nav');
  const pathname = usePathname();
  const { status, user } = useSession();
  const signedIn = status === 'authenticated' && user;
  const hidden = useHideOnScroll();
  // On a phone the search stretches out inside the bar; while it is open everything but the mark steps aside.
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const menuButton = useRef<HTMLButtonElement>(null);
  const isAdmin = signedIn && user.role === 'ADMIN';
  const counts =
    useBadges(
      (b): MenuCounts => ({
        messages: b.messages,
        notifications: b.notifications,
        deals: b.deals.renter.needsAction + b.deals.owner.needsAction,
      }),
      Boolean(signedIn) && !isAdmin,
    ).data ?? NO_COUNTS;
  const menuCount = counts.messages + counts.notifications + counts.deals;
  // What is Yoyo left the navigation (owner, 2026-12-17): the home's side tab and the footer lead there.
  // How it works and Saved left it too (owner, 2026-12-18): the footer keeps How it works, the account
  // menu keeps Saved. The bar holds Catalog alone, for everyone.
  const active = pathname === '/c' || pathname.startsWith('/c/') || pathname === '/search' ? '/c' : null;
  // Lending needs an account: a visitor goes through sign-in and comes back (RequireSession's `next`).
  // While the session loads the plain address: the page itself sends a visitor on (RequireSession).
  const viaSignIn = (path: string) =>
    status === 'anonymous' ? `/login?next=${encodeURIComponent(path)}` : path;
  const pages: readonly (readonly [string, string, string])[] = [['/c', '/c', tn('catalog')]];

  return (
    <>
      <header
        data-site-header
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 pt-3 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] focus-within:translate-y-0 focus-within:transition-none ${hidden ? '-translate-y-[calc(100%+8px)]' : ''}`}
      >
        {/* The capsule sits on the page's grid: its edges are the content's edges on every width. */}
        <div className="page">
          <div
            data-header-capsule=""
            className="border-ink/15 bg-canvas pointer-events-auto relative flex h-14 items-center gap-2 rounded-full border pr-[5px] pl-4 lg:h-[60px] lg:gap-3 lg:pr-2 lg:pl-5"
          >
            <Link
              href="/"
              data-site-brand
              aria-label={tn('homeLabel')}
              className="rounded-pill flex min-h-11 shrink-0 items-center gap-2 pr-1 max-lg:gap-1.5 max-lg:pr-0 lg:min-h-0"
            >
              <Mark size={22} />
              {/* On the narrowest phones (320px) the mark alone, so the search, the country, the language and
                signing in all fit; the link keeps its name. */}
              <Wordmark
                className={`text-2xl lg:text-2xl lg:max-xl:hidden ${searching ? 'max-lg:hidden' : ''}`}
              />
            </Link>

            {
              <nav aria-label={tn('main')} className="hidden lg:block">
                <NavPills activeHref={active}>
                  {pages.map(([key, href, label]) => (
                    <Link
                      key={key}
                      href={href}
                      data-nav-item=""
                      data-nav-href={key}
                      aria-current={active === key ? 'page' : undefined}
                      className={`rounded-pill flex h-10 items-center gap-2 px-2 text-sm font-semibold whitespace-nowrap transition-colors duration-200 xl:px-4 ${active === key ? 'text-ink' : 'text-ink/75 hover:text-ink'}`}
                    >
                      {key === '/c' && (
                        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 max-xl:hidden">
                          <path
                            d="M2 2.5h5v5H2zM9 2.5h5v5H9zM2 9.5h5v5H2zM9 9.5h5v5H9z"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          />
                        </svg>
                      )}
                      {label}
                    </Link>
                  ))}
                </NavPills>
              </nav>
            }

            <SearchField />

            {/* The phone bar: round search, Lend an item, the menu (owner). */}
            <div
              className={`ml-auto flex items-center gap-1.5 lg:hidden ${searching ? 'min-w-0 flex-1 justify-end' : 'shrink-0'}`}
            >
              <PhoneSearch open={searching} onOpenChange={setSearching} />
              {!searching && !isAdmin && (
                <Link
                  href="/listings/new"
                  aria-label={t('lendItem')}
                  className="bg-cta text-cta-fg border-cta rounded-pill inline-flex h-11 min-w-11 shrink-0 items-center justify-center border px-3 text-xs font-bold tracking-[0.03em] whitespace-nowrap uppercase shadow-[var(--cta-shadow)] max-[389px]:px-0 min-[430px]:text-sm"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] shrink-0">
                    <path
                      d="M12 5v14M5 12h14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span aria-hidden="true" className="pl-1.5 max-[389px]:hidden">
                    {t('lendItem')}
                  </span>
                </Link>
              )}
              {!searching && (
                <button
                  ref={menuButton}
                  type="button"
                  data-phone-menu-button=""
                  aria-haspopup="dialog"
                  aria-expanded={menu}
                  onClick={() => setMenu(true)}
                  className="border-ink/15 hover:border-ink/50 bg-surface rounded-pill relative grid size-11 shrink-0 place-items-center border transition-colors"
                >
                  <span className="sr-only">
                    {menuCount > 0 ? t('openMenuNew', { count: menuCount }) : t('openMenu')}
                  </span>
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="size-5 fill-none stroke-current [stroke-width:1.8] [stroke-linecap:round]"
                  >
                    <path d="M4 7h16M4 12h16M4 17h16" />
                  </svg>
                  {menuCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="bg-accent text-accent-fg border-canvas rounded-pill absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center border-2 px-[3px] text-xs font-bold tabular-nums"
                    >
                      {menuCount > 99 ? '99+' : menuCount}
                    </span>
                  )}
                </button>
              )}
            </div>

            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              {/* Preferences in one group: the country, the language and the theme. */}
              <div
                data-preferences=""
                className="rounded-pill border-ink/15 bg-surface flex items-center border p-0.5"
              >
                <CountryPicker country={country} grouped />
                <LanguageSwitcher grouped />
                <ThemeToggle
                  className={`${MENU_PILL} ${MENU_PILL_GROUPED} px-2.5 sm:px-2.5`}
                  iconClassName="size-4 sm:size-[18px]"
                />
              </div>
              {/* "+ Lend an item" (owner: back as before the concept pass, without the shadow): the one
                  filled pill of the bar, its + turning on hover; the listing builder, a visitor through sign-in
                  first. Not for the admin. In the bar from the first paint, so nothing beside it moves when the
                  session arrives (header-steady e2e). */}
              {!isAdmin && (
                <Link
                  href={viaSignIn('/listings/new')}
                  data-header-lend=""
                  className="group bg-cta text-cta-fg rounded-pill ease-yoyo inline-flex h-10 shrink-0 items-center gap-1.5 px-4 text-sm font-bold tracking-[0.03em] whitespace-nowrap uppercase transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="ease-yoyo size-4 shrink-0 transition-transform duration-300 group-hover:rotate-90 motion-reduce:transition-none motion-reduce:group-hover:rotate-0"
                  >
                    <path
                      d="M12 5v14M5 12h14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.25"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>{t('lendItem')}</span>
                </Link>
              )}
              {signedIn ? (
                <>
                  {user.role !== 'ADMIN' && (
                    <div className="max-lg:hidden">
                      <MessagesLink />
                    </div>
                  )}
                  {user.role !== 'ADMIN' && <NotificationBell />}
                  <div data-account-menu="">
                    <UserMenu user={user} />
                  </div>
                </>
              ) : status === 'anonymous' ? (
                // One way in for visitors: the flow decides after the email code whether it signs in or
                // creates an account. Outlined, so "+ Lend an item" stays the one filled pill.
                <Link
                  href="/login"
                  className="border-ink text-ink rounded-pill ease-yoyo hover:bg-ink/[0.06] inline-flex h-10 shrink-0 items-center border px-4 text-sm font-bold tracking-[0.03em] whitespace-nowrap uppercase transition-colors duration-150"
                >
                  {t('signIn')}
                </Link>
              ) : (
                // Still asking who is signed in (the page came with the session hint, SessionProvider
                // `hinted`): the room of messages, notifications and the account, so nothing moves when they
                // arrive. A visitor without the hint gets Sign in / Sign up in the first paint itself.
                <span aria-hidden="true" data-account-pending="" className="flex items-center gap-2">
                  <span className="size-10" />
                  <span className="size-10" />
                  <span className="bg-ink/10 rounded-pill size-10" />
                </span>
              )}
            </div>
          </div>
        </div>
      </header>
      {/* Room for the floating bar at the top of every page (the cinematic page runs under it). */}
      <div data-header-spacer aria-hidden="true" className="h-[72px] lg:h-[84px]" />
      <PhoneMenu
        open={menu}
        onClose={closeMenu}
        user={signedIn ? user : null}
        country={country}
        counts={counts}
      />
      <MobileTabBar />
    </>
  );
}
