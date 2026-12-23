'use client';

import type { OwnerListingSummary } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useCopyItemLink } from '@/components/deals/BookingLinkButton';
import { Link, useRouter } from '@/i18n/navigation';
import { formatEuros } from '@/lib/listings/money';
import { listingPath } from '@/lib/seo';
import { ListingActions, type LeadAction, type ListingAction } from './ListingActions';
import { ListingStatusBadge } from './ListingStatusBadge';
import { dateLocale } from '@/lib/deals/dates';

/** Where a tile leads: a live item to its page, anything else to the place it is worked on. */
function hrefOf(listing: OwnerListingSummary): string {
  if (listing.status === 'PUBLISHED') return listingPath(listing.id, listing.title);
  if (listing.status === 'REJECTED') return `/listings/${listing.id}/edit?step=basics`;
  return `/listings/${listing.id}/edit`;
}

/**
 * One of your own items in your profile's grid: the same square tile the public sees (photo, price on it,
 * title under it), plus what only you need: its status on the photo when it is not live, why a rejected one
 * was sent back, requests waiting, and a "…" menu with edit, copy link, hide or show, delete.
 */
export function OwnItemTile({
  listing,
  perform,
  eager = false,
}: {
  listing: OwnerListingSummary;
  perform(action: ListingAction): Promise<void>;
  eager?: boolean;
}) {
  const t = useTranslations('myListings');
  const locale = useLocale();
  const router = useRouter();
  const link = useCopyItemLink(listing.id);
  const title = listing.title ?? t('untitled');
  const live = listing.status === 'PUBLISHED';
  const archived = listing.status === 'ARCHIVED';
  const rejected = listing.status === 'REJECTED';

  const lead: LeadAction[] = archived
    ? []
    : [
        {
          label: rejected ? t('fix') : t('edit'),
          onSelect: () =>
            router.push(
              rejected ? `/listings/${listing.id}/edit?step=basics` : `/listings/${listing.id}/edit`,
            ),
        },
        ...(live ? [{ label: t('copyLink'), onSelect: () => void link.copy() }] : []),
      ];

  return (
    <article
      className="group/card relative flex flex-col gap-2"
      data-own-item=""
      data-status={listing.status}
    >
      <div className="border-ink/15 bg-mist rounded-media relative aspect-square overflow-hidden border">
        {listing.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- sized by the API's storage, 640×480
          <img
            src={listing.cover.card}
            alt=""
            width={640}
            height={480}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            className={`ease-yoyo size-full object-cover transition-transform duration-450 group-hover/card:scale-[1.04] ${listing.status === 'HIDDEN' || archived ? 'opacity-60' : ''}`}
          />
        ) : (
          <div className="text-ink/70 grid size-full place-items-center p-3 text-center text-sm font-bold">
            {t('noPhoto')}
          </div>
        )}
        {!live && (
          <ListingStatusBadge
            status={listing.status}
            size="sm"
            onPhoto
            className="absolute top-2 left-2 max-w-[calc(100%-1rem)] sm:top-3 sm:left-3"
          />
        )}
        <p
          className="bg-surface text-ink border-ink/15 rounded-pill absolute bottom-2 left-2 m-0 max-w-[calc(100%-1rem)] truncate border px-2.5 py-1 text-sm leading-snug font-bold tabular-nums max-[359px]:px-2 max-[359px]:text-xs sm:bottom-3 sm:left-3 sm:max-w-[calc(100%-1.5rem)] sm:px-3"
          data-price=""
        >
          {listing.dailyCents !== null
            ? t('perDay', { price: formatEuros(listing.dailyCents, locale) })
            : t('noPrice')}
        </p>
      </div>
      {/* The title, and the owner's "…" menu beside it: the photo keeps only the status and the price. */}
      <div className="flex min-w-0 items-center gap-1">
        <h2 className="m-0 min-w-0 flex-1 truncate px-0.5 text-sm leading-snug font-semibold sm:text-base">
          <Link
            href={hrefOf(listing)}
            title={title}
            className="after:rounded-media focus-visible:after:outline-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-3"
          >
            {title}
          </Link>
        </h2>
        <ListingActions
          listing={listing}
          perform={perform}
          lead={lead}
          menuLabel={t('more', { title })}
          className="[&_button[aria-haspopup]]:hover:border-ink/20 relative z-10 -my-1 shrink-0 has-[[aria-expanded=true]]:z-30 max-sm:-my-2 [&_button[aria-haspopup]]:border-transparent max-sm:[&_button[aria-haspopup]]:size-11 sm:[&_button[aria-haspopup]]:size-8"
        />
      </div>
      {rejected && listing.rejectionReason && (
        <div className="relative z-10 flex flex-col items-start gap-1.5 px-0.5">
          <p className="m-0 line-clamp-2 border-l-2 border-[var(--danger)] pl-2 text-sm leading-snug [overflow-wrap:anywhere]">
            <span className="sr-only">{t('reason')}: </span>
            {listing.rejectionReason}
          </p>
          <Link
            href={`/listings/${listing.id}/edit?step=basics`}
            className="text-sm font-bold underline decoration-1 underline-offset-4"
          >
            {t('fix')}
          </Link>
        </div>
      )}
      {live && <Activity activity={listing.activity} />}
    </article>
  );
}

/** A live item's pulse, under its title: requests and offers waiting (a way to answer), the next rental, earnings. */
function Activity({ activity }: { activity: OwnerListingSummary['activity'] }) {
  const t = useTranslations('myListings.activity');
  const locale = useLocale();
  const day = (d: string) =>
    new Intl.DateTimeFormat(dateLocale(locale), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
      new Date(`${d}T00:00:00Z`),
    );
  const waiting = [
    activity.requests > 0 && t('requests', { count: activity.requests }),
    activity.offers > 0 && t('offers', { count: activity.offers }),
  ].filter((line): line is string => Boolean(line));
  const facts = [
    activity.nextStart && t('next', { date: day(activity.nextStart) }),
    activity.earnedCents > 0 && t('earned', { amount: formatEuros(activity.earnedCents, locale) }),
  ].filter((line): line is string => Boolean(line));
  if (waiting.length === 0 && facts.length === 0) return null;
  return (
    <ul className="relative z-10 m-0 flex list-none flex-col gap-1 p-0 px-0.5 text-sm leading-snug">
      {waiting.map((line) => (
        <li key={line}>
          <Link
            href="/bookings?role=owner"
            className="inline-flex items-center gap-1.5 font-bold underline-offset-4 before:size-1.5 before:shrink-0 before:rounded-full before:bg-current before:content-[''] hover:underline max-sm:min-h-11"
          >
            {line}
          </Link>
        </li>
      ))}
      {facts.map((line) => (
        <li key={line} className="text-ink/70">
          {line}
        </li>
      ))}
    </ul>
  );
}
