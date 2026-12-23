'use client';

import { quote, type ListingPricing } from '@yoyo/domain';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS } from '@/components/ui/inputs';
import { checkListing, type ListingValues } from '@/lib/listings/listing-checks';
import { centsToInput, formatEuros, parseEuros } from '@/lib/listings/money';
import { useBuilder } from '../BuilderContext';

type NumericField = 'dailyCents' | 'weeklyDiscountPercent' | 'depositCents' | 'minDays' | 'maxDays';

const WHOLE = /^\d{1,9}$/;

/** A whole number as typed; empty → `empty`, anything else that is not one → NaN (shown as an error). */
function parseWhole(text: string, empty: number): number {
  const compact = text.trim();
  if (compact === '') return empty;
  return WHOLE.test(compact) ? Number(compact) : Number.NaN;
}

/** The typed text of a numeric field and its change handler, shared by the price fields and the rental length. */
function useNumericField(field: NumericField, kind: 'euros' | 'whole') {
  const locale = useLocale();
  const { draft } = useBuilder();
  const value = draft.values[field];
  const [text, setText] = useState(() =>
    kind === 'euros'
      ? centsToInput(value, locale)
      : value === null || Number.isNaN(value)
        ? ''
        : String(value),
  );

  function onChange(next: string) {
    setText(next);
    let parsed: number | null;
    if (kind === 'euros') {
      parsed = parseEuros(next);
      // An empty deposit means none; an empty daily price is "not set yet".
      if (parsed === null && field !== 'dailyCents') parsed = 0;
    } else parsed = parseWhole(next, field === 'weeklyDiscountPercent' ? 0 : Number.NaN);
    draft.change({ [field]: parsed } as Partial<ListingValues>);
  }

  return { text, onChange };
}

function AmountField({
  field,
  label,
  hint,
  suffix,
  kind,
}: {
  field: NumericField;
  label: string;
  hint: string;
  suffix: string;
  kind: 'euros' | 'whole';
}) {
  const { errorFor, touch, readOnly } = useBuilder();
  const { text, onChange } = useNumericField(field, kind);

  return (
    <Field label={label} hint={hint} error={errorFor(field)} suffix={suffix}>
      <input
        type="text"
        inputMode={kind === 'euros' ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={text}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => touch(field)}
        className={`${INPUT_CLASS} pr-16`}
      />
    </Field>
  );
}

/** One small number box inside the rental length line ("from [1] to [30] days"). */
function DaysInput({
  field,
  label,
  describedBy,
}: {
  field: 'minDays' | 'maxDays';
  label: string;
  describedBy: string;
}) {
  const { errorFor, touch, readOnly } = useBuilder();
  const { text, onChange } = useNumericField(field, 'whole');
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={errorFor(field) ? true : undefined}
      value={text}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
      onBlur={() => touch(field)}
      className="rounded-pill border-ink bg-surface text-ink min-h-11 w-16 border px-3 text-center text-base tabular-nums aria-[invalid=true]:border-2"
    />
  );
}

/** Shortest and longest rental as one field: "from [1] to [30] days" (owner). */
function RentalLength() {
  const t = useTranslations('builder.price');
  const { errorFor } = useBuilder();
  const id = useId();
  const error = errorFor('minDays') ?? errorFor('maxDays');
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="type-label mb-1.5">{t('length')}</legend>
      <div className="flex min-h-11 flex-wrap items-center gap-2 text-base">
        <span>{t('lengthFrom')}</span>
        <DaysInput
          field="minDays"
          label={t('minDays')}
          describedBy={`${id}-hint${error ? ` ${id}-error` : ''}`}
        />
        <span>{t('lengthTo')}</span>
        <DaysInput
          field="maxDays"
          label={t('maxDays')}
          describedBy={`${id}-hint${error ? ` ${id}-error` : ''}`}
        />
        <span>{t('lengthDays')}</span>
      </div>
      <p id={`${id}-hint`} className="text-ink/70 text-sm">
        {t('lengthHint')}
      </p>
      {error && (
        <p id={`${id}-error`} aria-live="polite" className="text-sm font-bold">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** What the owner receives for `days` (the rent: the renter pays the fee on top), or null. */
function payout(values: ListingValues, days: number) {
  try {
    const pricing = values as unknown as ListingPricing;
    const result = quote({ pricing, days, servicePercent: 0 });
    return { cents: result.ownerPayoutCents, discount: result.discountPercent };
  } catch {
    return null;
  }
}

/** Step 4: price a day, weekly discount, deposit and the rental lengths, checked like the API does. */
export function PriceStep() {
  const t = useTranslations('builder.price');
  const locale = useLocale();
  const { draft, category } = useBuilder();
  const { values } = draft;
  const priceErrors = Object.keys(checkListing(values, 'draft', { category, photoCount: 0 })).filter(
    (field) => ['dailyCents', 'weeklyDiscountPercent', 'depositCents', 'minDays', 'maxDays'].includes(field),
  );
  const ready = values.dailyCents !== null && priceErrors.length === 0;
  const examples = ready
    ? [...new Set([Math.max(1, values.minDays), Math.max(7, values.minDays)])]
        .filter((days) => days <= values.maxDays)
        .map((days) => ({ days, result: payout(values, days) }))
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-x-6 gap-y-6 @md:grid-cols-2">
        <AmountField field="dailyCents" label={t('daily')} hint={t('dailyHint')} suffix="€" kind="euros" />
        <AmountField
          field="depositCents"
          label={t('deposit')}
          hint={t('depositHint')}
          suffix="€"
          kind="euros"
        />
        <AmountField
          field="weeklyDiscountPercent"
          label={t('weekly')}
          hint={t('weeklyHintShort')}
          suffix="%"
          kind="whole"
        />
        <RentalLength />
      </div>

      <section
        aria-label={t('payout')}
        className="bg-ink text-canvas rounded-media border-ink/15 flex flex-col gap-3 border p-5"
      >
        <h3 className="type-label">{t('payout')}</h3>
        {examples.length > 0 ? (
          <dl className="grid gap-x-6 gap-y-2 @md:grid-cols-2">
            {examples.map(({ days, result }) =>
              result ? (
                <div key={days} className="flex flex-col">
                  <dt className="text-sm">{t('payoutFor', { days })}</dt>
                  <dd className="flex flex-wrap items-baseline gap-2">
                    <span className="text-2xl font-bold tabular-nums">
                      {formatEuros(result.cents, locale)}
                    </span>
                    {result.discount > 0 && (
                      <span className="text-sm">{t('payoutDiscount', { percent: result.discount })}</span>
                    )}
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
        ) : (
          <p className="text-sm">{t('payoutWaiting')}</p>
        )}
        <p className="text-sm">{t('payoutNote')}</p>
      </section>
    </div>
  );
}
