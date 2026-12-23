import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Flat (owner, 2026-11-29: "don't use gradients in the design"): no gradient fills and no coloured glows
 * anywhere on the site. A night block is flat night, a sheet is a flat film, the accent is a flat colour, and a
 * filled track is drawn with an element. No exception left: What is Yoyo's 3D stage is gone, its yo-yo is a flat
 * still on the home.
 */
const SRC = join(__dirname, '..');
const SKIP = [/\.test\.tsx?$/];

const GRADIENT = /gradient\(/;
/** A blurred shadow in the accent or an old blue (a halo, or a coloured fall of shadow). Spread-only rings are fine. */
const GLOW = /(?:\b0_0_[1-9]\d*(?:\.\d+)?px|\d+px_[1-9]\d*px)[^\]]*(?:accent|glow|77_124|158_210|47_95)/;
const CSS_GLOW =
  /(?:box|text)-shadow:[^;]*\b0 0 [1-9]\d*(?:\.\d+)?px[^;,]*(?:--accent|--glow|158 210|77 124|47 95)/;

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (file) => /\.(tsx?|css)$/.test(file) && !SKIP.some((rule) => rule.test(file)),
);

const offenders = (pattern: RegExp) =>
  sources.flatMap((file) =>
    readFileSync(join(SRC, file), 'utf8')
      .split('\n')
      .flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1}`] : [])),
  );

/** A radio or a checkbox marked in plain black: on the night ground the chosen one looks empty. */
const FIXED_MARK = /\baccent-(?:black|white)\b/;

describe('flat surfaces', () => {
  it('has no gradients', () => {
    expect(offenders(GRADIENT)).toEqual([]);
  });

  it('has no coloured glows', () => {
    expect([...offenders(GLOW), ...offenders(CSS_GLOW)]).toEqual([]);
  });

  it('marks radios and checkboxes in the ink of the theme', () => {
    expect(offenders(FIXED_MARK)).toEqual([]);
  });
});
