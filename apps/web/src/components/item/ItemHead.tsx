import type { AvailableItem, PublicListing } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { TrustPromiseId } from '@/components/trust/trust';

/**
 * The listing's own promises under its title (owner): the owner's checked ID only when
 * a moderator has confirmed it, the deposit only when there is one, and the contract every deal has. Today's
 * flow only; "every listing is reviewed" is not claimed (owner, 2026-12-18: no pre-moderation).
 */
export function listingPromises(item: Pick<AvailableItem, 'owner' | 'listing'>): {
  ownerChecked: string | undefined;
  promises: TrustPromiseId[];
} {
  return {
    ownerChecked: item.owner.identityVerified ? item.owner.name : undefined,
    promises: [...(item.listing.depositCents > 0 ? (['deposit'] as const) : []), 'contract'],
  };
}

type FactsListing = Pick<PublicListing, 'condition' | 'minDays' | 'maxDays' | 'city' | 'district'>;

/** One line of facts under the title: category · condition · min–max days · district, city. */
export function ItemFactsLine({
  listing,
  categoryName,
}: {
  listing: FactsListing;
  categoryName: string | undefined;
}) {
  const t = useTranslations('item');
  const tCondition = useTranslations('listingCondition');
  const place = [listing.district, listing.city].filter(Boolean).join(', ');
  const facts: ReactNode[] = [
    categoryName,
    listing.condition && t('top.condition', { condition: tCondition(listing.condition) }),
    listing.minDays === listing.maxDays
      ? t('booking.exactDays', { days: listing.minDays })
      : t('booking.days', { min: listing.minDays, max: listing.maxDays }),
    place || null,
  ].filter(Boolean);

  return (
    <p data-facts-line="" className="text-ink/80 text-lg leading-snug">
      {facts.map((fact, at) => (
        <span key={at}>
          {at > 0 && <span aria-hidden="true">{' · '}</span>}
          {fact}
        </span>
      ))}
    </p>
  );
}

const CHIP =
  'border-ink/25 rounded-pill hover:border-ink inline-flex min-h-11 items-center gap-1.5 border px-3.5 text-sm font-bold transition-colors max-[359px]:gap-1 max-[359px]:px-2.5 sm:min-h-10';

/** Photos / Map: anchors to the gallery and to the Where section (Map only when there is a place). */
export function ItemAnchors({ hasPlace }: { hasPlace: boolean }) {
  const t = useTranslations('item.top');
  return (
    <>
      <a href="#photos" className={CHIP}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor">
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" strokeWidth="1.75" />
          <path
            d="m4 16 5-5 4 4 2.5-2.5L20 17"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {t('photos')}
      </a>
      {hasPlace && (
        <a href="#where" className={CHIP}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor">
            <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" strokeWidth="1.75" />
            <circle cx="12" cy="10" r="2.25" strokeWidth="1.75" />
          </svg>
          {t('map')}
        </a>
      )}
    </>
  );
}
