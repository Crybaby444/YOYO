'use client';

import { ChoicePills } from '@/components/ui/ChoicePills';
import { CANCELLATION_POLICIES, type CancellationPolicyName } from '@yoyo/shared';
import { LISTING_LIMITS, type RulePreset } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { INPUT_CLASS } from '@/components/ui/inputs';
import { useBuilder } from '../BuilderContext';

/** Step 6 (first half): up to five rules of the owner's own (no ready-made rules, owner). */
export function RulesStep() {
  const t = useTranslations('builder.rules');
  const tRule = useTranslations('listingRules');
  const tCancel = useTranslations('cancellation');
  const { draft, errorFor, touch, readOnly } = useBuilder();
  const { rules } = draft.values;
  /** A rule just added and still empty lives here, not in the draft, so it is not an error yet. */
  const [extra, setExtra] = useState<string | null>(null);
  const extraInput = useRef<HTMLInputElement>(null);
  const shown = extra === null ? rules.custom : [...rules.custom, extra];

  useEffect(() => {
    if (extra === '') extraInput.current?.focus();
  }, [extra]);

  /** Ready-made rules are gone from the form (owner); one saved earlier can still be removed. */
  function removePreset(preset: RulePreset) {
    draft.change({ rules: { ...rules, preset: rules.preset.filter((key) => key !== preset) } });
  }

  const setCustom = (custom: string[]) => draft.change({ rules: { ...rules, custom } });

  return (
    <div className="flex flex-col gap-8">
      <fieldset className="flex flex-col gap-3" disabled={readOnly}>
        <legend className="type-label mb-1">{t('custom')}</legend>
        <p className="text-sm">{t('customHint', { max: LISTING_LIMITS.customRules })}</p>
        {rules.preset.length > 0 && (
          <ul className="flex flex-col gap-2">
            {rules.preset.map((preset) => (
              <li
                key={preset}
                className="rounded-pill border-ink/20 flex min-h-11 items-center justify-between gap-2 border pr-1 pl-4 text-base"
              >
                {tRule(preset)}
                <IconButton
                  label={t('removeNamed', { rule: tRule(preset) })}
                  onClick={() => removePreset(preset)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
                    <path
                      d="m7 7 10 10M17 7 7 17"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        <ol className="flex flex-col gap-3">
          {shown.map((rule, index) => (
            <li key={index} className="flex items-start gap-2">
              <Field
                label={t('customLabel', { number: index + 1 })}
                error={errorFor(`rules.custom.${index}`)}
                className="flex-1"
              >
                <input
                  ref={index === rules.custom.length ? extraInput : undefined}
                  type="text"
                  value={rule}
                  maxLength={LISTING_LIMITS.customRule.max}
                  placeholder={index < 2 ? t(index === 0 ? 'example1' : 'example2') : undefined}
                  onChange={(event) => {
                    const text = event.target.value;
                    if (index === rules.custom.length) {
                      setExtra(null);
                      setCustom([...rules.custom, text]);
                    } else setCustom(rules.custom.map((value, at) => (at === index ? text : value)));
                  }}
                  onBlur={() => touch(`rules.custom.${index}`)}
                  className={INPUT_CLASS}
                />
              </Field>
              <IconButton
                label={t('remove', { number: index + 1 })}
                onClick={() =>
                  index === rules.custom.length
                    ? setExtra(null)
                    : setCustom(rules.custom.filter((_, at) => at !== index))
                }
                className="mt-7 shrink-0"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
                  <path
                    d="m7 7 10 10M17 7 7 17"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </IconButton>
            </li>
          ))}
        </ol>
        <Button
          variant="ghost"
          className="self-start"
          disabled={shown.length >= LISTING_LIMITS.customRules || extra !== null}
          onClick={() => setExtra('')}
        >
          <span aria-hidden="true">+</span> {t('add')}
        </Button>
      </fieldset>
      <ChoicePills<CancellationPolicyName>
        legend={tCancel('title')}
        hint={tCancel(`${draft.values.cancellationPolicy}`)}
        choices={CANCELLATION_POLICIES.map((p) => ({ value: p, label: tCancel(`names.${p}`) }))}
        value={draft.values.cancellationPolicy}
        onChange={(cancellationPolicy) => draft.change({ cancellationPolicy })}
        disabled={readOnly}
      />
    </div>
  );
}
