'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { SearchBox } from '@/components/catalog/SearchBox';
import { usePathname } from '@/i18n/navigation';

/** A key press that is typing into something: the slash belongs to the field then, not to the search. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));

/** What was searched, on the results page, read from the address when the phone's search opens. */
const searchedWords = (pathname: string) =>
  pathname === '/search' ? (new URLSearchParams(window.location.search).get('q') ?? '') : '';

/**
 * The words searched on the results page, from the router's own search params: they change only once the client
 * has moved to the new address (read during render from `window.location` they would still be the old one).
 */
function useSearchedWords() {
  const pathname = usePathname();
  const q = useSearchParams()?.get('q');
  return pathname === '/search' ? (q ?? '') : '';
}

/** The header's box, keyed by the words so a new search on the results page starts from them. */
function HeaderBox({ words }: { words: string }) {
  const t = useTranslations('nav');
  return (
    <SearchBox key={`bar-${words}`} compact initialQuery={words} label={t('search')} className="w-full" />
  );
}

function HeaderBoxWithWords() {
  return <HeaderBox words={useSearchedWords()} />;
}

/** The field a shortcut should reach: the one that is shown at this width. */
const visibleField = () =>
  Array.from(document.querySelectorAll<HTMLInputElement>('[data-header-search] input')).find(
    (input) => input.offsetParent !== null,
  );

/**
 * The header's search on a computer (owner, Claude Design `Header`): a wide field filling the middle of the
 * capsule, with the same suggestions of categories, items and people under it. No key hint on it (owner); the
 * slash key and Ctrl/⌘ K bring the focus to it. On the results page it holds what was searched.
 * It is the one search field on every page, the home included: the home's own big box is gone (owner,
 * 2026-12-18), and with it the stepping aside that kept two fields off one screen (O3).
 */
export function SearchField() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const slash =
        event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !typing(event.target);
      const command = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey);
      if (!slash && !command) return;
      const own = box.current?.querySelector('input');
      if (!own || own.offsetParent === null) return; // a phone: PhoneSearch answers
      event.preventDefault();
      own.focus();
      own.select();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div ref={box} data-header-search="" className="hidden min-w-[120px] flex-1 lg:block">
      {/* useSearchParams needs a Suspense boundary on static pages: until it resolves, the empty field. */}
      <Suspense fallback={<HeaderBox words="" />}>
        <HeaderBoxWithWords />
      </Suspense>
    </div>
  );
}

/**
 * The search on a phone (owner): a round button in the bar that, pressed, stretches out into the field
 * across the bar itself; everything but the mark steps aside while it is open (SiteHeader). Escape and its
 * close button fold it back with the focus on the button; a search, a tap elsewhere or a page change fold it
 * back too.
 */
export function PhoneSearch({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const [query, setQuery] = useState('');
  const [returns, setReturns] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const expand = () => {
    setQuery(searchedWords(pathname));
    onOpenChange(true);
  };
  const fold = (refocus: boolean) => {
    onOpenChange(false);
    if (refocus) setReturns((n) => n + 1);
  };

  // A page change folds it back.
  useEffect(() => {
    onOpenChange(false);
  }, [pathname, onOpenChange]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const command = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey);
      if (!command || !button.current || button.current.offsetParent === null) return;
      if (visibleField()) return;
      event.preventDefault();
      setQuery(searchedWords(pathname));
      onOpenChange(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pathname, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    // The words (on the results page) selected, so typing replaces them, as in an address bar.
    const field = box.current?.querySelector('input');
    field?.focus();
    field?.select();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      onOpenChange(false);
      setReturns((n) => n + 1);
    };
    const onDown = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) onOpenChange(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, onOpenChange]);

  useEffect(() => {
    if (returns > 0) button.current?.focus();
  }, [returns]);

  if (open) {
    return (
      <div
        ref={box}
        data-header-search=""
        className="animate-search-open flex min-w-0 flex-1 items-center gap-[7px] [--search-from:6rem] motion-reduce:animate-none lg:hidden"
      >
        <SearchBox
          key={`bar-${query}`}
          compact
          initialQuery={query}
          label={t('search')}
          onGo={() => fold(false)}
          // `static`: the suggestions hang from the whole bar, not from the short field.
          className="static! min-w-0 flex-1"
        />
        <button
          type="button"
          aria-label={t('closeSearch')}
          onClick={() => fold(true)}
          className="border-ink/15 hover:border-ink/50 bg-surface rounded-pill ease-yoyo grid size-11 shrink-0 place-items-center border transition-[transform,border-color] duration-150 active:scale-[0.94]"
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
      </div>
    );
  }

  return (
    <button
      ref={button}
      type="button"
      aria-label={t('search')}
      onClick={expand}
      data-search-button=""
      className="border-ink/15 hover:border-ink/50 bg-surface rounded-pill ease-yoyo grid size-11 shrink-0 place-items-center border transition-[transform,border-color] duration-150 active:scale-[0.96] lg:hidden"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
        <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}
