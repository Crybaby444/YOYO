'use client';

import { Fragment, useId, useState, type Ref } from 'react';

export const CODE_LENGTH = 6;

type CodeInputProps = {
  /** The field's name for assistive tech (and visible when `showLabel`). */
  label: string;
  value: string;
  onChange(value: string): void;
  /** Called once each time the sixth digit arrives (typed or pasted). */
  onComplete?(code: string): void;
  /** Ids of texts that describe the field (the error, a hint). */
  describedBy?: string | undefined;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  inputRef?: Ref<HTMLInputElement>;
};

/** Only the digits, at most six: "482 916", "482-916" and a pasted sentence with the code all work. */
export function codeDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

/**
 * A 6-digit code, drawn as six boxes. Underneath it is ONE native field (`inputmode="numeric"`,
 * `autocomplete="one-time-code"`), stretched invisibly over the boxes: so the phone's keyboard offers the code
 * from the email or SMS, a paste fills every box, typing moves to the next box and Backspace to the one before,
 * and a screen reader hears one field with its value (Chrome's guidance: six separate inputs break autofill,
 * paste and screen readers). The box where the next digit goes carries the focus mark.
 */
export function CodeInput({
  label,
  value,
  onChange,
  onComplete,
  describedBy,
  invalid = false,
  disabled = false,
  autoFocus = false,
  inputRef,
}: CodeInputProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, CODE_LENGTH - 1);

  return (
    <div className="relative w-full sm:mx-auto sm:max-w-[22rem] lg:mx-0 lg:max-w-[25rem]">
      {/* Two groups of three, as the email writes it ("482 916"), a short rule between them. */}
      <div
        aria-hidden="true"
        className="grid grid-cols-[repeat(3,minmax(0,1fr))_0.5rem_repeat(3,minmax(0,1fr))] gap-1.5 min-[360px]:gap-2 sm:grid-cols-[repeat(3,1fr)_0.75rem_repeat(3,1fr)] sm:gap-2.5"
      >
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const isActive = focused && i === active;
          const digit = value[i];
          return (
            <Fragment key={i}>
              {i === CODE_LENGTH / 2 && <span className="bg-ink/40 h-0.5 w-full self-center" />}
              <span
                data-code-cell=""
                data-active={isActive ? 'true' : undefined}
                className={`rounded-media font-display relative grid h-16 place-items-center border text-[2.75rem] leading-none font-black tabular-nums transition-[border-color] duration-150 sm:aspect-[4/5] sm:h-auto sm:min-h-14 ${
                  isActive
                    ? 'border-ink border-2'
                    : invalid
                      ? 'border-2 border-[var(--danger)]'
                      : digit
                        ? 'border-ink'
                        : 'border-ink/30'
                }`}
              >
                {digit ?? ''}
                {/* Where the next digit goes: a still caret in the empty box (no blinking). */}
                {isActive && !digit && <span className="bg-ink absolute h-[42%] w-0.5 rounded-full" />}
              </span>
            </Fragment>
          );
        })}
      </div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        enterKeyHint="done"
        spellCheck={false}
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          const next = codeDigits(event.target.value);
          if (next === value) return;
          onChange(next);
          if (next.length === CODE_LENGTH) onComplete?.(next);
        }}
        // Over the boxes, invisible: the caret and the text are the boxes' job. 16px text: no zoom on iOS.
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent disabled:cursor-default"
      />
    </div>
  );
}
