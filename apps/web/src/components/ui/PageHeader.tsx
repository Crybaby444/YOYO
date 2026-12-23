import type { CSSProperties, ReactNode } from 'react';
import { displayFit, titleLine } from '@/lib/display-fit';

/** The empty room at the left of each figure and at the right of a "1", in em (Onest 700, measured). */
const LEFT_ROOM = [0.045, 0.013, 0.021, 0.021, 0.03, 0.05, 0.046, 0, 0.045, 0.042] as const;
const RIGHT_ROOM_OF_ONE = 0.095;

/**
 * A figure "1" keeps far more empty room at its right than any other, so a count that ends in it looked up to
 * 1.4px off the middle of its pill. How far to move such a count to the right, in em.
 */
export function countShift(count: ReactNode): number {
  const text = String(count);
  if (!/^\d*1$/.test(text)) return 0;
  return (RIGHT_ROOM_OF_ONE - LEFT_ROOM[Number(text[0])]!) / 2;
}

/**
 * The head of every working page, the same everywhere (DESIGN.md "Page"; owner, 2026-11-26: "one style,
 * one grid"; 2026-11-29: "centre the whole design"). By default it is composed on the page's centre axis:
 *
 *                      crumbs                     where the page sits (catalog, item)
 *                      [media]                    the thing's picture (a deal, a booking)
 *                  TITLE (count)
 *                      meta                       badges and facts of the thing
 *                      intro                      one line on what the page is
 *                    [actions]
 *   children ───────────────────────────────      what works on the whole page (chips, a notice)
 *
 * On a phone (below 640px) the same head reads from the left edge (owner, 2026-12-22).
 *
 * `align="start"` keeps the older head on the left edge with the actions on the right, for a page whose
 * work runs down a narrow column. The title shrinks only so far that its longest word fits the column (a
 * long Latvian or Russian word on a 320px phone), never above the page step.
 */
export function PageHeader({
  title,
  count,
  intro,
  action,
  crumbs,
  media,
  meta,
  children,
  titleLang,
  align = 'center',
}: {
  title: string;
  count?: ReactNode;
  intro?: ReactNode;
  action?: ReactNode;
  crumbs?: ReactNode;
  media?: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
  /** The language of the title when it is people's own text (an item's title). */
  titleLang?: string;
  /** `center` (default): on the page's axis. `start`: on the left edge, actions on the right. */
  align?: 'center' | 'start';
}) {
  const hasCount = count !== undefined && count !== null && count !== 0;
  // The badge stays with the last word (nowrap), so it never wraps alone onto its own line.
  const cut = title.search(/\S+$/);
  const head = hasCount && cut > 0 ? title.slice(0, cut) : '';
  const tail = hasCount && cut > 0 ? title.slice(cut) : title;
  // Kept on one line, the last word cannot break after its hyphen either: it is sized as one piece
  // ("Косилки-роботы"), or it would run out of its column.
  const sized = hasCount ? `${head}${tail.replace(/[-‐‑]/g, '0')}00` : title;
  const badge = (
    // As tall as the title's capitals: top on the cap line, bottom on the baseline. `1cap` is read from the
    // display face, so the pill keeps that face and only the number inside is set in the text face; 0.655em
    // is that cap height measured in the browser, for browsers without `cap`. inline-block with
    // overflow-hidden sits on the baseline by its bottom edge (a flex box would sit by its digits).
    // e2e/title-count.spec.ts measures all of it.
    <span
      data-title-count=""
      className="border-ink/20 rounded-pill ms-[0.22em] inline-block h-[0.655em] min-w-[0.655em] overflow-hidden border px-[0.18em] align-baseline whitespace-nowrap supports-[height:1cap]:h-[1cap] supports-[height:1cap]:min-w-[1cap]"
    >
      <span className="font-body flex h-full items-center justify-center text-[0.45em] leading-none font-bold tracking-normal normal-case">
        {/* Trimmed to the digits themselves, so they are centred and not their line box. */}
        <span
          className="relative block [text-box:trim-both_cap_alphabetic]"
          style={countShift(count) ? { left: `${countShift(count).toFixed(4)}em` } : undefined}
        >
          {count}
        </span>
      </span>
    </span>
  );
  const heading = (centred: boolean) => (
    <h1 className={`font-display leading-[0.88] font-black uppercase ${centred ? 'sm:text-center' : ''}`}>
      <span
        lang={titleLang}
        style={
          {
            ...displayFit(sized, { min: '1.75rem', max: 'var(--text-display-l)' }),
            '--fit-line': titleLine(title, 0.88),
          } as CSSProperties
        }
        className="text-display-fit block min-w-0 [line-height:var(--fit-line)] [overflow-wrap:anywhere] max-sm:hyphens-manual"
      >
        {head}
        {hasCount ? (
          <span className="whitespace-nowrap">
            {tail}
            {badge}
          </span>
        ) : (
          tail
        )}
      </span>
    </h1>
  );

  if (align === 'center') {
    return (
      <header data-align="center" className="flex flex-col items-start gap-5 sm:items-center sm:text-center">
        {crumbs && <div className="flex max-w-full sm:justify-center sm:[&_ol]:justify-center">{crumbs}</div>}
        {media && <div className="shrink-0">{media}</div>}
        <div className="@container flex w-full min-w-0 flex-col items-start gap-3 sm:items-center">
          {heading(true)}
          {meta && (
            <div className="flex max-w-full flex-wrap sm:justify-center sm:[&>*]:justify-center">{meta}</div>
          )}
          {intro && <p className="text-ink/75 max-w-read text-base leading-relaxed">{intro}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2.5 sm:justify-center">{action}</div>}
        {children && <div className="flex w-full min-w-0 flex-col gap-5 text-left">{children}</div>}
      </header>
    );
  }

  return (
    <header data-align="start" className="flex flex-col gap-5">
      {crumbs}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row sm:items-center">
          {media && <div className="shrink-0">{media}</div>}
          <div className="@container flex min-w-0 flex-1 flex-col gap-3">
            {heading(false)}
            {meta}
            {intro && <p className="text-ink/75 max-w-read text-base leading-relaxed">{intro}</p>}
          </div>
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{action}</div>}
      </div>
      {children}
    </header>
  );
}
