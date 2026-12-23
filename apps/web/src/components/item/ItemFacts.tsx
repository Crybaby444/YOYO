import type { AttributeDef, AttributeValue, Locale, PublicListing } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';

import { knownAttributes } from './sections';

type Format = { yes: string; no: string; locale: string };

/** One attribute value as people read it: a choice by its label, yes/no, a number with its unit. */
export function attributeText(def: AttributeDef, value: AttributeValue, { yes, no, locale }: Format): string {
  if (def.type === 'BOOLEAN') return value === true ? yes : no;
  if (def.type === 'SELECT') {
    const option = def.options?.find((choice) => choice.value === value);
    return option ? option.labels[locale as Locale] : String(value);
  }
  if (def.type === 'NUMBER' && typeof value === 'number') {
    const number = new Intl.NumberFormat(locale).format(value);
    return def.unit ? `${number} ${def.unit}` : number;
  }
  return String(value);
}

const ROW = 'grid gap-1 py-3.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4';

/**
 * Details: the condition and the category's characteristics (labels in the page's language, free text in
 * the item's). Values the category no longer knows are left out; with nothing to say, nothing is rendered.
 */
export function ItemFacts({ listing, attributes }: { listing: PublicListing; attributes: AttributeDef[] }) {
  const t = useTranslations('item.facts');
  const tCondition = useTranslations('listingCondition');
  const locale = useLocale();
  const format = { yes: t('yes'), no: t('no'), locale };
  const rows = knownAttributes(listing, attributes).map((def) => ({
    key: def.key,
    label: def.labels[locale as Locale],
    text: attributeText(def, listing.attributes[def.key]!, format),
    free: def.type === 'TEXT',
  }));
  if (!listing.condition && rows.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <h2 id="details-title" className="type-block">
        {t('details')}
      </h2>
      <dl className="border-ink/15 divide-ink/15 divide-y border-y max-sm:border-b-0">
        {listing.condition && (
          <div className={ROW}>
            <dt className="text-ink/75 font-bold">{t('condition')}</dt>
            <dd>{tCondition(listing.condition)}</dd>
          </div>
        )}
        {rows.map((row) => (
          <div key={row.key} className={ROW}>
            <dt className="text-ink/75 font-bold [overflow-wrap:anywhere] hyphens-auto">{row.label}</dt>
            <dd className="[overflow-wrap:anywhere]" lang={row.free ? listing.contentLocale : undefined}>
              {row.text}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Rules: where the item is picked up (city and district only, with the one privacy line;
 * `#where`, where the Map chip under the photos leads) and the owner's own rules, in the item's language.
 */
export function ItemRules({ listing }: { listing: PublicListing }) {
  const t = useTranslations('item.facts');
  const tRules = useTranslations('listingRules');
  const place = [listing.district, listing.city].filter(Boolean).join(', ');
  const hasRules = listing.rules.preset.length + listing.rules.custom.length > 0;
  if (!place && !hasRules) return null;

  return (
    <div className="flex flex-col gap-3">
      <h2 id="rules-title" className="type-block">
        {t('rules')}
      </h2>
      <dl className="border-ink/15 divide-ink/15 divide-y border-y max-sm:border-b-0">
        {place && (
          <div id="where" className={`${ROW} scroll-mt-40`}>
            <dt className="text-ink/75 font-bold">{t('pickup')}</dt>
            <dd className="flex flex-col gap-1">
              <span className="flex items-center gap-2 font-bold">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0">
                  <path
                    d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                  <circle cx="12" cy="10" r="2.25" fill="none" stroke="currentColor" strokeWidth="1.75" />
                </svg>
                <span className="[overflow-wrap:anywhere]">{place}</span>
              </span>
              <span className="text-ink/70 text-sm">{t('placeNote')}</span>
            </dd>
          </div>
        )}
        {hasRules && (
          <div className={ROW}>
            <dt className="text-ink/75 font-bold">{t('ownRules')}</dt>
            <dd>
              <ul className="flex flex-col gap-2">
                {listing.rules.preset.map((rule) => (
                  <li key={rule} className="flex gap-2">
                    <span aria-hidden="true" className="bg-ink mt-2 size-1.5 shrink-0 rounded-full" />
                    {tRules(rule)}
                  </li>
                ))}
                {listing.rules.custom.map((rule, index) => (
                  <li
                    key={index}
                    className="flex gap-2 [overflow-wrap:anywhere]"
                    lang={listing.contentLocale}
                  >
                    <span aria-hidden="true" className="bg-ink mt-2 size-1.5 shrink-0 rounded-full" />
                    {rule}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
