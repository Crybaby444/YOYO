'use client';

import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { INPUT_CLASS } from './inputs';

export type SelectSearchOption = { value: string; label: string };

/** Lower case without diacritics, so "riga" finds "Rīga" and "kokapstrade" finds "Kokapstrāde". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * The options whose label contains the query (case and diacritics folded); those where a word starts
 * with it come first, each group in the original order. An empty query keeps every option.
 */
export function filterOptions<T extends SelectSearchOption>(options: readonly T[], query: string): T[] {
  const q = fold(query.trim());
  if (!q) return [...options];
  const starts: T[] = [];
  const inside: T[] = [];
  for (const option of options) {
    const label = fold(option.label);
    const at = label.indexOf(q);
    if (at < 0) continue;
    const wordStart = label.split(/[\s\-/&,()]+/).some((word) => word.startsWith(q));
    (wordStart ? starts : inside).push(option);
  }
  return [...starts, ...inside];
}

/** The label with the first folded match of the query in bold ink, the rest a little lighter. */
function Marked({ label, query }: { label: string; query: string }): ReactNode {
  const q = fold(query.trim());
  // Folding can change the length (ligatures are rare in our names); fall back to plain text then.
  const folded = fold(label);
  const at = q ? folded.indexOf(q) : -1;
  if (at < 0 || folded.length !== label.length) return label;
  return (
    <span className="text-ink/75">
      {label.slice(0, at)}
      <strong className="text-ink font-bold">{label.slice(at, at + q.length)}</strong>
      {label.slice(at + q.length)}
    </span>
  );
}

/**
 * A long list as a type-ahead dropdown (DESIGN rule: more than ~7 options; fewer stay pills). A WAI-ARIA
 * combobox like CityInput and AddressSearch: typing filters, arrows move, Enter takes the highlighted
 * option, Escape closes and restores the chosen label. The list opens right under the field (no sheet),
 * rows are 48px on a phone, 44px from `sm`; the chosen option keeps a check.
 */
export function SelectSearch({
  label,
  options,
  value,
  onChange,
  placeholder,
  emptyText,
  clearLabel,
  hint,
  error,
  disabled = false,
  className = '',
}: {
  label: string;
  options: readonly SelectSearchOption[];
  value: string | null;
  onChange(value: string): void;
  placeholder: string;
  /** Said when the typed text matches nothing. */
  emptyText: string;
  /** Accessible name of the button that clears the typed text. */
  clearLabel: string;
  hint?: string | undefined;
  error?: string | undefined;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const input = useRef<HTMLInputElement>(null);
  const chosen = options.find((option) => option.value === value) ?? null;
  /** The text while the person is typing; null = show the chosen label. */
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const query = typed ?? '';
  const shown = useMemo(() => filterOptions(options, query), [options, query]);
  const text = typed ?? chosen?.label ?? '';

  function openList(start = query) {
    setOpen(true);
    const list = filterOptions(options, start);
    const at = start ? 0 : list.findIndex((option) => option.value === value);
    setActive(Math.max(0, at));
  }

  function close() {
    setOpen(false);
    setTyped(null);
  }

  function choose(option: SelectSearchOption) {
    onChange(option.value);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return openList();
      if (shown.length)
        setActive((i) => (i + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      const option = shown[active];
      if (option) choose(option);
    } else if (event.key === 'Escape' && (open || typed !== null)) {
      event.preventDefault();
      close();
    }
  }

  const expanded = open && !disabled;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="type-label">
        {label}
      </label>
      <div className="relative">
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={expanded && shown.length ? `${id}-${active}` : undefined}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(event) => {
            setTyped(event.target.value);
            openList(event.target.value);
          }}
          onClick={() => !open && openList()}
          onKeyDown={onKeyDown}
          onBlur={() => close()}
          className={`${INPUT_CLASS} pr-20 disabled:cursor-not-allowed disabled:opacity-60`}
        />
        <div className="absolute inset-y-0 right-2 flex items-center gap-0.5">
          {text && !disabled && (
            <button
              type="button"
              aria-label={clearLabel}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                setTyped('');
                openList('');
                input.current?.focus();
              }}
              className="hover:bg-ink/[0.06] focus-visible:outline-accent grid size-9 place-items-center rounded-full focus-visible:outline-2 max-sm:-mr-1 max-sm:size-11"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
                <path
                  d="m7 7 10 10M17 7 7 17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={`pointer-events-none mr-1.5 size-4 transition-transform duration-150 ${expanded ? 'rotate-180' : ''} ${disabled ? 'opacity-60' : ''}`}
          >
            <path
              d="m6 9 6 6 6-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div
          hidden={!expanded}
          className="border-ink/15 bg-surface rounded-media animate-pop-in shadow-pop absolute top-[calc(100%+6px)] right-0 left-0 z-30 border p-1.5"
        >
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            className="max-h-[252px] overflow-y-auto overscroll-contain"
          >
            {shown.map((option, index) => {
              const selected = option.value === value;
              return (
                <li
                  key={option.value}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={selected}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    choose(option);
                  }}
                  onPointerEnter={() => setActive(index)}
                  ref={(node) => {
                    if (node && index === active && expanded) node.scrollIntoView?.({ block: 'nearest' });
                  }}
                  className={`rounded-media flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3.5 text-base sm:min-h-11 ${index === active ? 'bg-ink/10' : ''} ${selected && !query ? 'font-bold' : ''}`}
                >
                  <span className="truncate">
                    <Marked label={option.label} query={query} />
                  </span>
                  {selected && (
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
                      <path
                        d="m5 12.5 4.5 4.5L19 7.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && (
            <p role="status" className="text-ink/70 px-3.5 py-3 text-sm">
              {emptyText}
            </p>
          )}
        </div>
      </div>
      {hint && (
        <p id={hintId} className="text-ink/70 text-sm">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} aria-live="polite" className="text-sm font-bold">
          {error}
        </p>
      )}
    </div>
  );
}
