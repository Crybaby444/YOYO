import type { CSSProperties } from 'react';

/**
 * Letters in the longest unbreakable piece of `text`. A browser may break a line after a hyphen, so
 * "E-pasts" counts as "E-" and "pasts". Letters are counted as the reader sees them (ģ is one).
 */
export function longestWord(text: string): number {
  const pieces = text.normalize('NFC').split(/\s+|(?<=[-‐‑])/u);
  return Math.max(1, ...pieces.map((piece) => [...piece].length));
}

/**
 * Inline style for the `text-display-fit` utility (globals.css): the display title is sized from
 * the width of its container (an `@container` ancestor) so that its longest word fits on one line,
 * never larger than `max` and never smaller than `min`. With `locale` the word is measured by its own
 * capitals instead of an average letter, so a long word is set as large as it can stand whole.
 */
export function displayFit(
  text: string,
  { min, max, locale }: { min?: string; max: string; locale?: string },
): CSSProperties {
  const words = text.normalize('NFC').split(/\s+|(?<=[-‐‑])/u);
  const widest = locale
    ? Math.max(1, ...words.map((word) => capsEm(word, locale))).toFixed(2)
    : longestWord(text);
  return {
    '--fit-chars': widest,
    ...(locale ? { '--fit-em': 1 } : {}),
    ...(min ? { '--fit-min': min } : {}),
    '--fit-max': max,
  } as CSSProperties;
}

/**
 * How wide each capital, figure and mark of the home heading is, in em: Sofia Sans Extra Condensed 900 with the
 * heading's -0.01em tracking, every subset loaded (latin, latin-ext, cyrillic), measured in Chromium on
 * 2026-12-14. The heading is set in capitals, so only capitals are listed. A whole-line average per
 * language (the old LINE_EM) was up to 15% off for half lines such as "BACK.", so the widths are per glyph now.
 */
export const GLYPH_EM: Readonly<Record<string, number>> = {
  '0': 0.437,
  '1': 0.381,
  '2': 0.397,
  '3': 0.409,
  '4': 0.457,
  '5': 0.415,
  '6': 0.436,
  '7': 0.413,
  '8': 0.441,
  '9': 0.435,
  A: 0.477,
  B: 0.438,
  C: 0.463,
  D: 0.467,
  E: 0.393,
  F: 0.387,
  G: 0.471,
  H: 0.478,
  I: 0.214,
  J: 0.207,
  K: 0.459,
  L: 0.359,
  M: 0.58,
  N: 0.479,
  O: 0.47,
  P: 0.419,
  Q: 0.47,
  R: 0.451,
  S: 0.394,
  T: 0.408,
  U: 0.47,
  V: 0.469,
  W: 0.648,
  X: 0.458,
  Y: 0.452,
  Z: 0.402,
  Ā: 0.477,
  Č: 0.463,
  Ē: 0.393,
  Ģ: 0.471,
  Ī: 0.214,
  Ķ: 0.459,
  Ļ: 0.359,
  Ņ: 0.479,
  Š: 0.394,
  Ū: 0.47,
  Ž: 0.402,
  А: 0.477,
  Б: 0.435,
  В: 0.438,
  Г: 0.339,
  Д: 0.543,
  Е: 0.393,
  Ё: 0.393,
  Ж: 0.68,
  З: 0.43,
  И: 0.476,
  Й: 0.476,
  К: 0.46,
  Л: 0.471,
  М: 0.58,
  Н: 0.478,
  О: 0.47,
  П: 0.475,
  Р: 0.419,
  С: 0.463,
  Т: 0.408,
  У: 0.47,
  Ф: 0.603,
  Х: 0.458,
  Ц: 0.51,
  Ч: 0.46,
  Ш: 0.645,
  Щ: 0.677,
  Ъ: 0.455,
  Ы: 0.641,
  Ь: 0.425,
  Э: 0.445,
  Ю: 0.67,
  Я: 0.443,
  ' ': 0.124,
  '.': 0.245,
  ',': 0.267,
  '!': 0.241,
  '?': 0.379,
  '-': 0.345,
  '–': 0.52,
  '—': 0.615,
  '’': 0.267,
  "'": 0.185,
  '"': 0.37,
  ':': 0.235,
  ';': 0.255,
  '(': 0.216,
  ')': 0.216,
  '&': 0.471,
  '€': 0.451,
  '%': 0.675,
};

/** A glyph the table does not know is taken as wide as the widest capital (Ж), so the line still fits. */
const UNKNOWN_GLYPH_EM = 0.68;

/** Kerning and rounding are not in the table: one percent of room keeps every line inside its frame. */
const FIT_ROOM = 1.01;

/** The width of a heading piece set in capitals, in em (`locale` decides the capitals, as CSS uppercase does). */
export function capsEm(text: string, locale: string): number {
  const caps = text.normalize('NFC').toLocaleUpperCase(locale);
  return [...caps].reduce((sum, glyph) => sum + (GLYPH_EM[glyph] ?? UNKNOWN_GLYPH_EM), 0) * FIT_ROOM;
}

/** Phones only: the type shrinks just so far that the longest word fits its `@container` (DESIGN.md "Phone"). */
export const PHONE_FIT =
  'max-sm:[font-size:clamp(var(--fit-min),calc(100cqi/var(--fit-w)),var(--fit-max))] max-sm:[overflow-wrap:break-word]';

/** `PHONE_FIT` for the display face, with the line height its own letters need, on every width. */
export const PHONE_FIT_CAPS = `${PHONE_FIT} [line-height:var(--fit-line)]!`;

/**
 * The line height of capitals by the letters of the text itself: people write their items in their own language, so
 * a Latvian title stands on an English page too. The numbers are those of globals.css for a page's own titles.
 */
export function titleLine(text: string, otherwise = 0.95): number {
  const letters = text.normalize('NFC');
  if (/[ģķļņāčēīšūž]/i.test(letters)) return 1.08;
  return /[а-яё]/i.test(letters) ? 1 : otherwise;
}

/** How wide a letter of the text face (Onest 700) is at most on average over a long word, in em. */
const ONEST_EM = 0.62;

/**
 * Inline style for `PHONE_FIT`: the longest word of `text` as wide as it is drawn, in em. `display`: the display
 * face in capitals, by its own letters; otherwise the text face.
 */
export function phoneFit(
  text: string,
  { min, max, locale, display = true }: { min: string; max: string; locale: string; display?: boolean },
): CSSProperties {
  const pieces = text.normalize('NFC').split(/\s+|(?<=[-‐‑])/u);
  const width = display
    ? Math.max(1, ...pieces.map((piece) => capsEm(piece, locale)))
    : longestWord(text) * ONEST_EM;
  return {
    '--fit-w': width.toFixed(2),
    '--fit-min': min,
    '--fit-max': max,
    '--fit-line': titleLine(text),
  } as CSSProperties;
}
