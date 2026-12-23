import type { OwnerSummary } from '@yoyo/shared';
import { PHONE_FIT, phoneFit } from '@/lib/display-fit';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { profilePath } from '@/lib/seo';
import { Stars } from '@/components/reviews/Stars';
import { formatScore } from '@/components/reviews/format';
import { sinceLabel } from '@/lib/month-label';

/** "AB" from "Anna Bērziņa", "A" from "Anna", "A" from "@444anna". */
export function initials(name: string): string {
  // `@olga.k` (owner, 2026-11-16: usernames everywhere) gives "O".
  return (
    name
      .replace(/^@/, '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      // A username that starts with digits ("@444anna") takes its first letter, not "4".
      .map((part) => (part.match(/\p{L}/u)?.[0] ?? Array.from(part)[0] ?? '').toUpperCase())
      .join('')
  );
}

/**
 * Who lends the item, as everyone may see them (no email, no phone): initials, name, city and on Yoyo
 * since, and the rating when there are reviews. Name and avatar are one link to the profile (owner,
 * 2026-12-10: no chips, no "No reviews yet", no "More from"); the avatar is not a stop of its own.
 */
export function OwnerCard({ owner }: { owner: OwnerSummary }) {
  const t = useTranslations('item.owner');
  const tr = useTranslations('reviews');
  const locale = useLocale();
  const since = sinceLabel(owner.memberSince, locale);
  const href = profilePath(owner.id);

  return (
    <div className="sheet border-ink/15 rounded-media flex flex-col gap-4 border p-5 sm:p-6">
      <div className="flex items-center gap-4">
        <Link
          href={href}
          aria-hidden="true"
          tabIndex={-1}
          className="bg-canvas text-ink ring-ink font-display grid size-14 shrink-0 place-items-center rounded-full text-2xl font-black ring-[1.5px]"
        >
          {initials(owner.name)}
        </Link>
        <div className="min-w-0 max-sm:@container max-sm:flex-1">
          <p className="type-caption">{t('label')}</p>
          <h2 className="text-xl leading-tight font-bold [overflow-wrap:anywhere]">
            <Link
              href={href}
              className={`underline-offset-4 hover:underline max-sm:-my-2.5 max-sm:block max-sm:min-h-11 max-sm:py-2.5 ${PHONE_FIT}`}
              style={phoneFit(owner.name, { min: '0.875rem', max: '1.25rem', locale, display: false })}
            >
              {owner.name}
            </Link>
          </h2>
          {owner.username && owner.name !== `@${owner.username}` && (
            <p className="text-base font-bold [overflow-wrap:anywhere]" data-username="">
              @{owner.username}
            </p>
          )}
          <p className="text-sm">
            {owner.city ? t('sinceIn', { since, city: owner.city }) : t('since', { since })}
          </p>
        </div>
      </div>
      {owner.rating !== null && (
        <p className="m-0 flex items-center gap-2.5 text-sm" data-owner-rating="">
          <span className="font-display text-3xl leading-none font-black tabular-nums" aria-hidden="true">
            {formatScore(owner.rating, locale, true)}
          </span>
          <Stars value={owner.rating} />
          <span className="text-ink/75">{tr('count', { count: owner.reviewCount })}</span>
        </p>
      )}
    </div>
  );
}

/** Their usual answer time in plain steps; slower than a day is not advertised. */
export function answerSpeed(minutes: number | null): 'hour' | 'hours' | 'day' | null {
  if (minutes === null) return null;
  if (minutes <= 60) return 'hour';
  if (minutes <= 180) return 'hours';
  if (minutes <= 1440) return 'day';
  return null;
}
