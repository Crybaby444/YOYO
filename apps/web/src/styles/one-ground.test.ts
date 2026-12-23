import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * One ground per theme (owner, 2026-12-14: "no different shades, only one"). Every old ground name (`--surface`, `--mist`, `--band`, `--accent-soft`) is the
 * page's one ground, so a class that relied on one of them to be seen draws nothing any more. These guards
 * keep the component sweep from coming back:
 * - a hover or focus state is a translucent ink track, a darker edge or an underline, never a "second paper";
 * - what is chosen is the accent (filled ink), never the old soft accent;
 * - no raw drop shadow and no frosted glass on the site's own surfaces: hairlines separate;
 * - no text lighter than ink/60 (5.0:1 on cream, 6.7:1 on dark; ink/55 fails AA on cream).
 *
 * Left out on purpose: the admin panel (light only, the owner takes it separately, 2026-12-10). Photo overlays may
 * blur the photo under a small label (a listing card's demo tag, the gallery's counter). The home, What is Yoyo
 * merged in, is in.
 */
const SRC = join(__dirname, '..');
const SKIP = [/\.test\.tsx?$/, /^components\/admin\//, /^app\/\[locale\]\/admin\//];
/** Small labels laid over a photo: the blur is of the photo, not a second ground. */
const PHOTO_OVERLAYS = ['components/catalog/ListingCard.tsx', 'components/item/Gallery.tsx'];

/** A state variant (hover, focus, pressed, open, chosen…) that paints an old ground name. Breakpoints are fine. */
const STATE_FILL =
  /\b(?:(?:group|peer)-)?(?:hover|focus|focus-visible|focus-within|active|open|checked|selected|aria-[\w-]+|data-\[[^\]]*\])(?:\/\w+)?:bg-(?:mist|surface|band|canvas)\b/;

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (file) => /\.tsx?$/.test(file) && !SKIP.some((rule) => rule.test(file)),
);

const offenders = (pattern: RegExp, allowed: string[] = []) =>
  sources
    .filter((file) => !allowed.includes(file))
    .flatMap((file) =>
      readFileSync(join(SRC, file), 'utf8')
        .split('\n')
        .flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1}`] : [])),
    );

describe('one ground: the component sweep', () => {
  it('no hover, focus or open state paints an old ground name', () => {
    expect(offenders(STATE_FILL)).toEqual([]);
  });

  it('nothing is painted with the old soft accent or the band', () => {
    expect(offenders(/\bbg-(?:accent-soft|band)\b/)).toEqual([]);
  });

  it('no raw drop shadow in a colour of its own', () => {
    expect(offenders(/shadow-\[[^\]]*rgba?\(/)).toEqual([]);
  });

  it('no frosted glass on the site, only over a photo', () => {
    expect(offenders(/\bbackdrop-blur\b/, PHOTO_OVERLAYS)).toEqual([]);
  });

  it('no text lighter than ink/60', () => {
    expect(offenders(/\btext-ink\/(?:[0-9]|[1-4][0-9]|5[0-9])\b|\btext-ink\/\[0?\.[0-5]/)).toEqual([]);
  });

  it('the home stands on the one ground: no night panel, no moment, no second paper in its blocks', () => {
    // Every block of the home (Near you and What the fee pays for included) and the calculator.
    const HOME = [
      'app/[locale]/page.tsx',
      ...readdirSync(join(SRC, 'components/home-slides'))
        .filter((file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file))
        .map((file) => `components/home-slides/${file}`),
      'components/market/LendCalculator.tsx',
      'components/market/LendDays.tsx',
    ];
    expect(HOME).toContain('components/home-slides/NearSlide.tsx');
    const SECOND_GROUND =
      /\bbg-(?:night|surface|mist|band|accent-soft)\b|bg-\[var\(--(?:night|paper)\)\]|\bmoment\b(?!-)|tone="night"/;
    const hits = HOME.flatMap((file) =>
      readFileSync(join(SRC, file), 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          // Comments may name what is gone; only code counts.
          !/^\s*(?:\*|\/\/|\{\/\*)/.test(line) && SECOND_GROUND.test(line) ? [`${file}:${index + 1}`] : [],
        ),
    );
    expect(hits).toEqual([]);
  });
});
