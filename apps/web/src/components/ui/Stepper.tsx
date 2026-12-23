'use client';

import { useId, useState } from 'react';

type StepperProps = {
  /** The field's visible name. */
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange(value: number): void;
  /** Names of the two buttons for a screen reader, such as "One euro less". */
  lessLabel: string;
  moreLabel: string;
  /** Drawn before or after the number (a currency sign), not part of what is typed. */
  prefix?: string;
  suffix?: string;
  /** A quiet line that says the limits; read with the field. */
  hint?: string;
  /** Spans the whole width of its column instead of stopping at 320px (the home calculator: as wide as the month). */
  wide?: boolean;
  /** Extra classes for the visible name, such as the side padding of a column whose field runs edge to edge. */
  labelClassName?: string;
  className?: string;
};

const BUTTON =
  'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-ink/45 bg-canvas text-ink transition-[transform,background-color,border-color] duration-150 ease-yoyo hover:border-ink hover:bg-ink/[0.06] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 disabled:active:scale-100';

/**
 * A whole number to type, with − and + on either side (Baymard: always give a typed field beside a control that
 * moves a value; a slider alone is too fine for an exact price). The field is a native text input with numeric
 * keys on phones. While typing, a whole number inside the limits counts at once; anything else (empty, 0, too
 * large, letters) is corrected when the field is left or Enter is pressed: clamped to the limits, or the last
 * good value when nothing usable was typed. The buttons stop at the limits.
 */
export function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  lessLabel,
  moreLabel,
  prefix,
  suffix,
  hint,
  wide = false,
  labelClassName = '',
  className = '',
}: StepperProps) {
  const id = useId();
  // What is in the field while it is being typed; null shows the value itself.
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));

  const settle = () => {
    if (draft === null) return;
    const digits = draft.replace(/\D/g, '');
    const next = digits ? clamp(Number(digits)) : value;
    setDraft(null);
    if (next !== value) onChange(next);
  };

  const type = (text: string) => {
    setDraft(text);
    if (!/^\s*\d+\s*$/.test(text)) return;
    const n = Number(text);
    if (n >= min && n <= max && n !== value) onChange(n);
  };

  const nudge = (by: number) => {
    setDraft(null);
    onChange(clamp(value + by));
  };

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className={`type-label ${labelClassName}`}>
        {label}
      </label>
      <div
        data-stepper=""
        className={`border-ink rounded-pill bg-surface has-[input:focus-visible]:outline-accent flex w-full items-center gap-2 border p-1 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-3 ${wide ? '' : 'max-w-80'}`}
      >
        <button
          type="button"
          aria-label={lessLabel}
          aria-controls={id}
          disabled={value <= min}
          onClick={() => nudge(-step)}
          className={BUTTON}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-current [stroke-width:2] [stroke-linecap:round]"
          >
            <path d="M6 12h12" />
          </svg>
        </button>
        <span className="font-display flex min-w-0 flex-1 items-baseline justify-center text-[2.125rem] leading-none font-black tabular-nums">
          {prefix && <span aria-hidden="true">{prefix}</span>}
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            aria-describedby={hint ? `${id}-hint` : undefined}
            value={draft ?? String(value)}
            onChange={(e) => type(e.target.value)}
            onBlur={settle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') settle();
              else if (e.key === 'ArrowUp' && value < max) {
                e.preventDefault();
                nudge(step);
              } else if (e.key === 'ArrowDown' && value > min) {
                e.preventDefault();
                nudge(-step);
              }
            }}
            // As wide as what is typed, so the sign stays beside the number; never under 44px, so it is easy to tap.
            style={{ width: `${Math.max(1, (draft ?? String(value)).length) + 0.25}ch` }}
            className={`min-h-11 min-w-11 bg-transparent outline-none ${prefix ? 'text-left' : suffix ? 'text-right' : 'text-center'}`}
          />
          {suffix && (
            <span aria-hidden="true" className="ml-[0.2em]">
              {suffix}
            </span>
          )}
        </span>
        <button
          type="button"
          aria-label={moreLabel}
          aria-controls={id}
          disabled={value >= max}
          onClick={() => nudge(step)}
          className={BUTTON}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-current [stroke-width:2] [stroke-linecap:round]"
          >
            <path d="M6 12h12M12 6v12" />
          </svg>
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="sr-only">
          {hint}
        </p>
      )}
    </div>
  );
}
