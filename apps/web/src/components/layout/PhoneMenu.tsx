'use client';

import type { Country, PublicUser } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, type ReactNode } from 'react';
import { Mark } from '@/components/brand/Mark';
import { THEME_TOGGLE_ROUND, ThemeToggle } from '@/components/theme/ThemeToggle';
import { useTheme } from '@/components/theme/ThemeProvider';
import { LanguageLinks } from '@/components/ui/LanguageLinks';
import { useToast } from '@/components/ui/Toast';
import { Wordmark } from '@/components/ui/Wordmark';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useSession } from '@/lib/session/SessionProvider';
import { publicNameOf } from '@/components/settings/sections';
import { CountryPicker } from './CountryPicker';
import { initials } from './UserMenu';

/** The counts the menu shows on its tiles (the header's one badges query). */
export type MenuCounts = { messages: number; notifications: number; deals: number };

const PILL =
  'rounded-pill flex min-h-12 items-center justify-center gap-2 border px-3 text-sm font-bold tracking-[0.03em] whitespace-nowrap uppercase';

const iconClass =
  'size-5 shrink-0 fill-none stroke-current [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round]';

function Count({ value }: { value: number }) {
  if (value <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="bg-accent text-accent-fg rounded-pill inline-flex h-6 min-w-6 items-center justify-center px-1 text-xs font-bold tabular-nums"
    >
      {value > 99 ? '99+' : value}
    </span>
  );
}

function Tile({
  href,
  label,
  name,
  icon,
  count = 0,
  current,
}: {
  href: string;
  label: string;
  /** The accessible name, with the count in words. */
  name?: string;
  icon: ReactNode;
  count?: number;
  current: boolean;
}) {
  return (
    <li className="min-w-0">
      <Link
        href={href}
        aria-current={current ? 'page' : undefined}
        className={`bg-surface rounded-media text-ink flex min-h-[76px] flex-col justify-between gap-2 border p-3 ${current ? 'border-ink' : 'border-ink/15 hover:border-ink/40'}`}
      >
        <span className="flex h-6 items-center justify-between">
          {icon}
          <Count value={count} />
        </span>
        {/* With a count, the name is "Notifications, 2 unread" in words. It is the link's text, not an aria-label
            over different visible text ("2 Notifications"), so the name holds what is seen (WCAG 2.5.3). */}
        <span className="text-sm font-bold" aria-hidden={name ? true : undefined}>
          {label}
        </span>
        {name && <span className="sr-only">{name}</span>}
      </Link>
    </li>
  );
}

/**
 * The menu of a phone (owner, 2026-12-10, Claude Design `HeaderPhoneMenu*`): the one place for navigation on a
 * phone website, which has no tab bar. A modal dialog drawn as the header's capsule grown into a card over an
 * ink shade: the mark and Close on top, the pages (Home, Catalog; How it works is not here, the footer keeps
 * it) in the display face with a dot at the current one, then for
 * a signed-in person their public name (as on the profile), the tiles Messages / Notifications / My deals /
 * Wallet / Saved / Settings with their counts (two columns, three rows: no tile alone on a row),
 * Lend an item, the country, the language and the theme, and Sign out. A visitor gets Lend an item, Sign in and Sign up.
 * The focus goes to Close; Escape, the shade or any link closes it and the focus returns to the menu button.
 */
export function PhoneMenu({
  open,
  onClose,
  user,
  country,
  counts,
}: {
  open: boolean;
  onClose(): void;
  user: PublicUser | null;
  country: Country;
  counts: MenuCounts;
}) {
  const t = useTranslations('header');
  const tn = useTranslations('nav');
  const td = useTranslations('dealsMenu');
  const tm = useTranslations('mySpace');
  const tl = useTranslations('language');
  const tt = useTranslations('theme');
  const { resolved: theme } = useTheme();
  const tnotes = useTranslations('notifications');
  const ts = useTranslations('saved');
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      closeButton.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  // A computer's width has the full header: a menu left open there would be a modal no one can see.
  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia('(min-width: 1024px)');
    const follow = () => {
      if (wide.matches) onClose();
    };
    follow();
    wide.addEventListener('change', follow);
    return () => wide.removeEventListener('change', follow);
  }, [open, onClose]);

  // A page change (a link inside, or the browser's back) closes it.
  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  const at = (p: string) => (p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(`${p}/`));
  const admin = user?.role === 'ADMIN';

  async function onSignOut() {
    onClose();
    await signOut();
    router.push('/');
    toast.show(t('signedOut'));
  }

  const pages = [
    ['/', tn('home'), at('/')],
    ['/c', tn('catalog'), at('/c') || at('/search')],
  ] as const;

  return (
    <dialog
      ref={dialog}
      aria-label={t('menu')}
      data-phone-menu=""
      onClose={onClose}
      onClick={(event) => {
        const d = dialog.current;
        if (!d) return;
        if (event.target === d) {
          // A click on the shade (the backdrop reports the dialog itself as the target).
          const r = d.getBoundingClientRect();
          const inside =
            event.clientX >= r.left &&
            event.clientX <= r.right &&
            event.clientY >= r.top &&
            event.clientY <= r.bottom;
          if (!inside) onClose();
          return;
        }
        if ((event.target as HTMLElement).closest('a[href]:not([hreflang])')) onClose();
      }}
      className="bg-canvas text-ink border-ink/15 rounded-float open:animate-pop-in mx-5 mt-3 mb-auto max-h-[calc(100dvh-24px)] w-auto max-w-none overflow-y-auto border p-0 shadow-[var(--header-shadow)] backdrop:bg-black/60 lg:hidden"
    >
      <div className="bg-canvas sticky top-0 z-[1] flex h-[54px] items-center pr-[5px] pl-4">
        <Link
          href="/"
          aria-label={tn('homeLabel')}
          className="mr-auto inline-flex min-h-11 min-w-[22px] items-center gap-2"
        >
          <Mark size={22} />
          <Wordmark className="text-2xl" />
        </Link>
        <button
          ref={closeButton}
          type="button"
          aria-label={t('closeMenu')}
          onClick={onClose}
          className="border-ink/15 bg-surface rounded-pill grid size-11 shrink-0 place-items-center border"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <div className="flex flex-col gap-4 px-4 pt-2 pb-4">
        {user && !admin && (
          <Link
            href={`/u/${user.id}`}
            aria-current={at(`/u/${user.id}`) ? 'page' : undefined}
            className="flex min-h-12 items-center gap-3"
          >
            {/* The cream step with an ink ring, as on the profile and in the settings. */}
            <span
              aria-hidden="true"
              className="bg-canvas text-ink ring-ink rounded-pill grid size-11 shrink-0 place-items-center text-sm font-bold tracking-[0.03em] ring-[1.5px]"
            >
              {initials(user.name)}
            </span>
            <span className="min-w-0 flex-1">
              {/* The public name, the same one the profile shows (one person, one name); a long
                  handle ends in an ellipsis on one line rather than breaking inside itself. */}
              <span className="block truncate leading-[22px] font-bold" title={publicNameOf(user)}>
                {publicNameOf(user)}
              </span>
              <span className="text-ink/75 block text-sm">{tm('menu')}</span>
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        )}

        <nav aria-label={tn('main')}>
          <ul>
            {pages.map(([href, label, current]) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  className="font-display flex min-h-12 items-center gap-2.5 text-[40px] leading-[0.88] font-black uppercase"
                >
                  {label}
                  {current && (
                    <span aria-hidden="true" className="bg-accent rounded-pill size-2.5 shrink-0" />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {user && !admin && (
          <ul className="grid grid-cols-2 gap-2">
            <Tile
              href="/messages"
              label={t('messages')}
              name={counts.messages > 0 ? t('messagesUnread', { count: counts.messages }) : undefined}
              count={counts.messages}
              current={at('/messages')}
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
                  <path d="M4 5.5h16v10.5H9l-5 4z" />
                </svg>
              }
            />
            <Tile
              href="/notifications"
              label={tnotes('title')}
              name={
                counts.notifications > 0
                  ? t('notificationsUnread', { count: counts.notifications })
                  : undefined
              }
              count={counts.notifications}
              current={at('/notifications')}
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
                  <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />
                </svg>
              }
            />
            <Tile
              href="/bookings"
              label={td('myDeals')}
              name={
                counts.deals > 0 ? `${td('myDeals')}, ${td('waiting', { count: counts.deals })}` : undefined
              }
              count={counts.deals}
              current={at('/bookings')}
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
                  <path d="M7 3.5h7l4 4v13H7z" />
                  <path d="M14 3.5v4h4M10 12h5M10 15.5h5" />
                </svg>
              }
            />
            <Tile
              href="/wallet"
              label={td('wallet')}
              current={at('/wallet')}
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
                  <path d="M4 7.5h16v12H4zM4 7.5l11.5-3.5v3.5M20 11.5h-5a2 2 0 0 0 0 4h5" />
                </svg>
              }
            />
            <Tile
              href="/saved"
              label={ts('title')}
              current={at('/saved')}
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
                  <path d="M12 19.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z" />
                </svg>
              }
            />
            <Tile
              href="/settings"
              label={t('settings')}
              current={at('/settings')}
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true" className={iconClass}>
                  <path d="M5 7h9M18 7h1M5 17h1M10 17h9" />
                  <circle cx="16" cy="7" r="2" />
                  <circle cx="8" cy="17" r="2" />
                </svg>
              }
            />
          </ul>
        )}

        {admin ? (
          <Link href="/admin" className={`${PILL} bg-cta text-cta-fg border-cta`}>
            {t('moderation')}
          </Link>
        ) : (
          <Link
            href="/listings/new"
            className={`${PILL} bg-cta text-cta-fg border-cta shadow-[var(--cta-shadow)]`}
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
            {t('lendItem')}
          </Link>
        )}

        {!user && (
          // One way in: the flow decides after the email code whether it signs in or signs up.
          <Link href="/login" className={`${PILL} bg-surface text-ink border-ink`}>
            {t('signIn')}
          </Link>
        )}

        {/* The bottom row: the country, the language, and under them the theme on screen with its toggle. */}
        <div className="border-ink/15 flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <CountryPicker country={country} variant="menu" />
            <LanguageLinks label={tl('label')} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-bold">{tt('current', { name: tt(theme) })}</span>
            <ThemeToggle className={THEME_TOGGLE_ROUND} iconClassName="size-5" />
          </div>
        </div>

        {user && (
          <div className="flex">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-11 min-w-11 items-center text-base font-bold underline decoration-1 underline-offset-4"
            >
              {t('signOut')}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
