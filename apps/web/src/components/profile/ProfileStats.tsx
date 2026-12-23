'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type CSSProperties, useState } from 'react';
import { FollowersDialog } from '@/components/people/ProfileSocial';
import { useFollowerCount } from '@/lib/people/queries';

/**
 * The profile's three numbers, always three and always in the same places, zeros too (owner, 2026-12-11, D5:
 * here only): items, followers (opens who they are), finished deals. Whom the person follows is private.
 */
export function ProfileStats({
  userId,
  name,
  items,
  followers,
  deals,
}: {
  userId: string;
  name: string;
  items: number;
  followers: number;
  deals: number;
}) {
  const [open, setOpen] = useState(false);
  const count = useFollowerCount(userId, followers);
  return (
    <>
      <StatsRow items={items} followers={count} deals={deals} onFollowers={() => setOpen(true)} />
      <FollowersDialog userId={userId} name={name} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * The row itself. With `onFollowers` the followers open their list; without it (the preview in the settings)
 * the row only shows. Numbers that are still on their way (`null`) keep their place as a quiet bar.
 */
export function StatsRow({
  items,
  followers,
  deals,
  onFollowers,
}: {
  items: number | null;
  followers: number | null;
  deals: number | null;
  onFollowers?: () => void;
}) {
  const t = useTranslations('profile');
  const tp = useTranslations('people');
  const format = useFormatter();
  const longest = Math.max(
    1,
    ...[items, followers, deals].map((value) => (value === null ? 1 : format.number(value).length)),
  );
  const followersStat = <Stat value={followers} label={tp('followers', { count: followers ?? 0 })} />;

  return (
    <ul
      data-profile-stats=""
      style={{ '--digits': longest } as CSSProperties}
      className="m-0 grid w-full list-none grid-cols-3 gap-x-2 p-0 text-center [grid-area:stats] @lg:max-w-md @lg:text-left"
    >
      <li className="@container min-w-0">
        <Stat value={items} label={t('stats.items', { count: items ?? 0 })} />
      </li>
      <li className="@container min-w-0">
        {onFollowers ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onFollowers}
            className="w-full rounded-md [text-align:inherit] underline-offset-4 hover:underline"
          >
            {followersStat}
          </button>
        ) : (
          followersStat
        )}
      </li>
      <li className="@container min-w-0">
        <Stat value={deals} label={t('deals', { count: deals ?? 0 })} />
      </li>
    </ul>
  );
}

/** The word under a number takes half the gap at its sides too: "подписчиков" stays whole at 390px. */
const LABEL = 'text-ink/70 -mx-1 mt-1 block text-xs font-semibold sm:mx-0 @[8.5rem]:text-sm';

/**
 * A number and what it counts. The three numbers share one size, the block step of the display scale (no
 * size of its own), smaller only when the longest of them (`--digits`) needs it to stay on one line in a third
 * of the row, as 128,450 on a phone.
 */
function Stat({ value, label }: { value: number | null; label: string }) {
  const format = useFormatter();
  if (value === null) {
    return (
      <>
        <span aria-hidden="true" data-stat-pending="" className="flex h-(--text-display-s) items-center">
          <span className="bg-ink/10 rounded-pill inline-block h-5 w-9 animate-pulse" />
        </span>
        <span className={LABEL}>{label}</span>
      </>
    );
  }
  return (
    <>
      <span className="font-display block h-(--text-display-s) text-[length:min(var(--text-display-s),calc(100cqi/(var(--digits)*0.46)))] leading-(--text-display-s) font-black whitespace-nowrap tabular-nums">
        {format.number(value)}
      </span>{' '}
      <span className={LABEL}>{label}</span>
    </>
  );
}
