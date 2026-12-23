import type { PublicProfile } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode } from 'react';
import { initials } from '@/components/item/OwnerCard';
import { ProfileActions } from '@/components/people/ProfileSocial';
import { sinceLabel } from '@/lib/month-label';
import { profileNames } from '@/lib/profile/names';
import { ProfileAbout } from './ProfileAbout';
import { ProfileStats, StatsRow } from './ProfileStats';

/**
 * Where the parts sit, by the width of the header itself: on a phone the avatar with the stats beside it and
 * the name under them; under 21.5rem the stats need the whole line, so the name moves up beside the
 * avatar; from 32rem (a computer, beside the rating card too) the avatar stands on the left of everything and
 * the name, the numbers, the words, the meta line and the actions share one edge beside it. The reading order
 * never changes.
 */
const AREAS =
  "[grid-template-areas:'avatar_name''stats_stats''body_body'] " +
  "@[21.5rem]:[grid-template-areas:'avatar_stats''name_name''body_body'] " +
  "@lg:[grid-template-areas:'avatar_name''avatar_stats''avatar_body']";

/**
 * Who the person is (owner, 2026-12-11): no sheet, on the page itself, across the page. The
 * avatar, the name with one tick for a confirmed identity, what they have and who follows them, their few words,
 * where and since when, and the actions. Whom they follow is never shown. `aside` is the trust block on the
 * right of it (under it where there is no room).
 *
 * `preview`: the same header as others see it, drawn in Settings → Profile while you type: no heading
 * (the settings page has its own h1), nothing to press, no actions. Its numbers may
 * still be on their way (`pending`).
 */
export function ProfileHeader({
  user,
  aside,
  preview,
}: {
  user: PublicProfile['user'];
  aside?: ReactNode;
  preview?: { pending: boolean };
}) {
  const t = useTranslations('profile.hero');
  const locale = useLocale();
  const since = t('memberSince', { since: sinceLabel(user.memberSince, locale) });
  const { first, handle } = profileNames(user);
  const tick = user.identityVerified ? <VerifiedMark label={t('verified')} /> : null;
  const Root = preview ? 'div' : 'header';
  return (
    <Root
      {...(preview
        ? { 'data-profile-preview': '' }
        : { 'aria-labelledby': 'profile-name', 'data-profile-header': '' })}
      className={
        preview
          ? 'mx-auto grid w-full max-w-[46rem] items-center gap-8'
          : // The profile's one structure (owner): the header starts on the page's edge, as the First
            // steps, the tabs and the items under it do; the rating card takes the split's 24rem column.
            aside
            ? 'layout-split w-full'
            : 'grid w-full'
      }
    >
      <div className="@container min-w-0">
        <div
          className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-5 @lg:items-start @lg:gap-x-10 ${AREAS}`}
        >
          <span
            aria-hidden="true"
            className="font-display bg-canvas text-ink border-ink grid size-20 place-items-center rounded-full border-[1.5px] text-4xl leading-none font-black [grid-area:avatar] @[21.5rem]:size-24 @[21.5rem]:text-5xl @lg:size-36 @lg:text-7xl"
          >
            {initials(first ?? user.name)}
          </span>
          <div className="@container min-w-0 [--name-max:var(--text-display-m)] [grid-area:name] @lg:[--name-max:var(--text-display-l)]">
            {first ? (
              <NameLine
                text={first}
                tick={tick}
                heading={!preview}
                style={nameFit(first, user.identityVerified)}
                className="font-display text-[length:var(--name-size)] leading-[0.95] font-black uppercase"
              />
            ) : (
              <NameLine
                text={handle ?? user.name}
                tick={tick}
                heading={!preview}
                className="text-[length:min(1.5rem,11cqi)] leading-tight font-bold"
              />
            )}
            {first && handle && (
              <p className="text-ink/70 mt-1 text-base [overflow-wrap:anywhere]">{handle}</p>
            )}
          </div>
          {preview ? (
            <StatsRow
              items={preview.pending ? null : user.listingCount}
              followers={preview.pending ? null : user.followers}
              deals={preview.pending ? null : user.completedDeals}
            />
          ) : (
            <ProfileStats
              userId={user.id}
              name={user.name}
              items={user.listingCount}
              followers={user.followers}
              deals={user.completedDeals}
            />
          )}
          <div className="-mt-2 flex min-w-0 flex-col gap-5 [grid-area:body] @lg:mt-0">
            <div className="flex flex-col gap-1.5">
              <ProfileAbout about={user.about} />
              <p className="text-ink/70 text-sm">{user.city ? `${user.city} · ${since}` : since}</p>
            </div>
            {!preview && <ProfileActions userId={user.id} name={user.name} />}
          </div>
        </div>
      </div>
      {aside}
    </Root>
  );
}

/** Letters of the display face about half as wide again as the rest. */
const WIDE = /[mwжмфшщыюæœ]/giu;

/**
 * The size at which the longest word of a first name, with the tick after it, fits the line it has: a name is
 * made smaller, never broken inside a word. A capital of the display face takes 0.5em, a wide one 0.75em.
 */
function nameFit(name: string, ticked: boolean): CSSProperties {
  const ems = Math.max(
    ...name
      .split(/(?<=-)|\s+/u)
      .map((word) => [...word].length * 0.5 + (word.match(WIDE)?.length ?? 0) * 0.25),
  );
  const room = ticked ? '(100cqi - 2.25rem)' : '100cqi';
  return { '--name-size': `clamp(0.875rem, calc(${room} / ${ems}), var(--name-max))` } as CSSProperties;
}

/**
 * The h1 and the tick right after its last letters. The end of the name and the tick never part: the last
 * word of a name (words end at a space or a hyphen), the last character of a handle, which may break anywhere.
 */
function NameLine({
  text,
  tick,
  heading,
  className,
  style,
}: {
  text: string;
  tick: ReactNode;
  /** The page's h1 (the profile); off in the settings' preview, which is not the page's heading. */
  heading: boolean;
  className: string;
  style?: CSSProperties;
}) {
  const Name = heading ? 'h1' : 'p';
  const cut = text.startsWith('@') ? text.length - 1 : text.search(/[^\s-]+-?$/u);
  return (
    <div className={`whitespace-nowrap ${className}`} style={style}>
      <Name id={heading ? 'profile-name' : undefined} className="inline [overflow-wrap:anywhere]">
        {cut > 0 && (
          <span className="whitespace-normal">
            {text.slice(0, cut)}
            <wbr />
          </span>
        )}
        {text.slice(cut)}
      </Name>
      {tick}
    </div>
  );
}

/**
 * The one tick of a profile: a moderator has confirmed who this is. Centred on the capitals of the name, at any
 * size of it (owner): its middle (0.75rem up) at half their height.
 */
function VerifiedMark({ label }: { label: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
      className="ml-2 inline-block size-6 align-[calc(0.3275em-0.75rem)] supports-[height:1cap]:align-[calc(0.5cap-0.75rem)]"
      data-verified=""
    >
      <title>{label}</title>
      <circle cx="12" cy="12" r="10" className="fill-accent" />
      <path
        d="m7.8 12.4 2.8 2.8 5.6-6"
        className="stroke-accent-fg fill-none [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
      />
    </svg>
  );
}
