import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'tokens.css'), 'utf8');
/** The frozen Claude Design canvas tokens (2026-12-10, v1): an archive since 2026-12-14. */
const canvasCss = readFileSync(join(__dirname, '../../design/canvas-tokens.css'), 'utf8');

/** Every `--name: value;` of a stylesheet, comments dropped and white space normalised. */
function declarations(src: string): Map<string, string> {
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = new Map<string, string>();
  for (const [, name, value] of clean.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g))
    out.set(name!, value!.replace(/\s+/g, ' ').trim().toLowerCase());
  return out;
}

/** The main `:root` block (the one with the tokens), without the colour-scheme blocks or the fallback. */
const rootBlock = (() => {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const at = clean.lastIndexOf(':root {', clean.indexOf('--canvas: light-dark('));
  return clean.slice(at, clean.indexOf('\n}\n', at));
})();
const app = declarations(rootBlock);
const canvas = declarations(canvasCss);

type Theme = 'light' | 'dark';
/** A token's value in one theme: `light-dark(L, D)` picks its side, `var(--x)` follows x. */
function value(name: string, theme: Theme): string {
  const raw = app.get(name);
  if (raw === undefined) throw new Error(`--${name} is not in tokens.css`);
  const ref = raw.match(/^var\(--([\w-]+)\)$/);
  if (ref) return value(ref[1]!, theme);
  const pair = raw.match(/^light-dark\((.+)\)$/);
  if (pair) {
    const sides = pair[1]!.split(/,(?![^(]*\))/).map((side) => side.trim());
    expect(sides, `--${name}`).toHaveLength(2);
    return theme === 'light' ? sides[0]! : sides[1]!;
  }
  return raw;
}
const both = (name: string) => ({ light: value(name, 'light'), dark: value(name, 'dark') });

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => {
  expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
};
const lum = (c: Rgb) => {
  const [r, g, b] = c
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: Rgb, b: Rgb) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};
/** `rgba(r, g, b, a)` laid over a solid ground: the colour the eye sees. */
const over = (rgba: string, ground: Rgb): Rgb => {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  return [r!, g!, b!].map((v, i) => v * a! + ground[i]! * (1 - a!)) as Rgb;
};

/** The themes' colours. Owner, 2026-12-14: the light ground is the cream paper, not white. */
const TABLE: Record<string, { light: string; dark: string }> = {
  canvas: { light: '#f4f1e6', dark: '#0b0e19' },
  ink: { light: '#0a0b0e', dark: '#f4f1e6' },
  'moment-fg': { light: '#0a0b0e', dark: '#f4f1e6' },
  accent: { light: '#0a0b0e', dark: '#f4f1e6' },
  'cta-bg': { light: '#0a0b0e', dark: '#f4f1e6' },
  'turn-bg': { light: '#0a0b0e', dark: '#f4f1e6' },
  'marquee-bg': { light: '#0a0b0e', dark: '#f4f1e6' },
  'accent-fg': { light: '#f4f1e6', dark: '#0b0e19' },
  'cta-fg': { light: '#f4f1e6', dark: '#0b0e19' },
  'turn-fg': { light: '#f4f1e6', dark: '#0b0e19' },
  'marquee-fg': { light: '#f4f1e6', dark: '#0b0e19' },
  night: { light: '#0a0b0e', dark: '#f4f1e6' },
  paper: { light: '#f4f1e6', dark: '#0b0e19' },
  'night-dim': { light: '#5b5f66', dark: '#a9aeb6' },
  danger: { light: '#c8391d', dark: '#f0735a' },
  'sticker-ember': { light: '#c8391d', dark: '#f0735a' },
  chrome: { light: '#c9cdd4', dark: '#c9cdd4' },
};
const GROUND_ALIASES = [
  'surface',
  'band',
  'mist',
  'moment-bg',
  'moment-surface',
  'sheet-bg',
  'accent-soft',
  'sticker-mint',
  'sticker-lavender',
  'sticker-sun',
  'sticker-violet',
  ...[...app.keys()].filter((name) => name.startsWith('tone-')),
];
const SHADOWS = [...app.keys()].filter((name) => name.endsWith('-shadow'));
const STRENGTHS = [10, 15, 20, 25, 30, 45, 55, 60, 65, 70, 75, 80];

describe('tokens: one ground per theme (owner, 2026-12-14; A-T-072 §4.1)', () => {
  it('every colour token has the table’s light and dark value', () => {
    const actual = Object.fromEntries(Object.keys(TABLE).map((name) => [name, both(name)]));
    expect(actual).toEqual(TABLE);
  });

  it('every ground alias resolves to --canvas in both themes', () => {
    expect(GROUND_ALIASES.length).toBeGreaterThanOrEqual(19);
    for (const name of GROUND_ALIASES) expect(app.get(name), `--${name}`).toBe('var(--canvas)');
    for (const theme of ['light', 'dark'] as const)
      for (const name of GROUND_ALIASES) expect(value(name, theme), `--${name}`).toBe(TABLE.canvas![theme]);
  });

  it('ink at fixed strengths is the type colour of each theme', () => {
    for (const n of STRENGTHS) {
      const alpha = String(n / 100);
      expect(both(`ink-${n}`)).toEqual({
        light: `rgba(10, 11, 14, ${alpha})`,
        dark: `rgba(244, 241, 230, ${alpha})`,
      });
    }
  });

  it('every colour token is written once: light-dark(), a var() of one, or the chrome', () => {
    const colours = [...app.entries()].filter(([, v]) => /#|rgba?\(|light-dark/.test(v));
    for (const [name, v] of colours) expect(v, `--${name}`).toMatch(/^light-dark\(|^#c9cdd4$/);
  });

  describe.each(['light', 'dark'] as const)('contrast in %s (WCAG 2.x)', (theme) => {
    const ground = rgb(value('canvas', theme));
    const ink = (n: number) => over(value(`ink-${n}`, theme), ground);
    const c = (fg: string, bg: string = value('canvas', theme)) => ratio(rgb(fg), rgb(bg));

    it('type on the ground: ink AAA, ink/70 ≥ 7, ink/60 ≥ 4.5 (floor for text), ink/45 ≥ 3 (field edges)', () => {
      expect(c(value('ink', theme))).toBeGreaterThanOrEqual(7);
      expect(ratio(ink(70), ground)).toBeGreaterThanOrEqual(7);
      expect(ratio(ink(60), ground)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(ink(45), ground)).toBeGreaterThanOrEqual(3);
    });

    it('the accent pairs: ≥ 7 for type on the accent and the accent on the ground', () => {
      for (const [fg, bg] of [
        ['accent-fg', 'accent'],
        ['cta-fg', 'cta-bg'],
        ['turn-fg', 'turn-bg'],
        ['marquee-fg', 'marquee-bg'],
        ['paper', 'night'],
      ])
        expect(c(value(fg!, theme), value(bg!, theme)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
      expect(c(value('accent', theme))).toBeGreaterThanOrEqual(7);
    });

    it('danger ≥ 4.5 on the ground, and the ground as type on a danger fill', () => {
      expect(c(value('danger', theme))).toBeGreaterThanOrEqual(4.5);
      expect(c(value('canvas', theme), value('danger', theme))).toBeGreaterThanOrEqual(4.5);
    });

    it('the quiet third line (night-dim) ≥ 4.5 on the ground', () => {
      expect(c(value('night-dim', theme))).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('is flat: every shadow token is none', () => {
    expect(SHADOWS.length).toBeGreaterThanOrEqual(8);
    for (const name of SHADOWS) expect(app.get(name), `--${name}`).toBe('none');
  });

  it('follows the OS unless data-theme pins one theme', () => {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(clean).toMatch(/:root\s*\{\s*color-scheme:\s*light dark;\s*\}/);
    expect(clean).toMatch(/:root\[data-theme='light'\]\s*\{\s*color-scheme:\s*light;\s*\}/);
    expect(clean).toMatch(/:root\[data-theme='dark'\]\s*\{\s*color-scheme:\s*dark;\s*\}/);
    expect(clean).not.toMatch(/prefers-color-scheme/);
  });

  it('a browser without light-dark() gets the light side of every light-dark() token', () => {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const at = clean.indexOf('@supports not (color: light-dark(#000, #fff))');
    expect(at).toBeGreaterThan(-1);
    const fallback = declarations(clean.slice(at, clean.indexOf('\n}\n', at)));
    const pairs = [...app.entries()].filter(([, v]) => v.startsWith('light-dark('));
    expect([...fallback.keys()].sort()).toEqual(pairs.map(([name]) => name).sort());
    for (const [name] of pairs) expect(fallback.get(name), `--${name}`).toBe(value(name, 'light'));
  });

  it('the admin panel stays light whatever the theme (owner, 2026-12-10)', () => {
    const globals = readFileSync(join(__dirname, '../app/globals.css'), 'utf8');
    expect(globals).toMatch(/:root:has\(\[data-admin-root\]\)\s*\{\s*color-scheme:\s*light;/);
  });

  it('keeps the canvas archive’s spacing, sizes and durations (its colours are history)', () => {
    expect(canvasCss).toMatch(/ARCHIVE/);
    const differences: string[] = [];
    for (const [name, v] of canvas) {
      if (!/^(page|stack|sheet-pad|card|tools|rail|dur)-/.test(name)) continue;
      // The home's chapter interval was cut on purpose after the archive (owner, 2026-12-18: "too much empty
      // space"): 72 / 40px now, checked by e2e/home-composition.spec.ts instead.
      if (/^page-chapter/.test(name)) continue;
      // The phone gutter grew from the archive's 16px on purpose (one 20px edge for every page, the home's).
      if (name === 'page-gutter-phone') {
        expect(app.get(name)).toBe('20px');
        continue;
      }
      if (app.get(name) !== v) differences.push(`--${name}: app ${app.get(name)} / canvas ${v}`);
    }
    expect(differences).toEqual([]);
  });

  it('a moment takes its ground and type from the tokens, with no second shade inside', () => {
    const globals = readFileSync(join(__dirname, '../app/globals.css'), 'utf8');
    const at = globals.indexOf('@utility moment {');
    const moment = globals.slice(at, globals.indexOf('}', at));
    expect(moment).toMatch(/background-color:\s*var\(--moment-bg\)/);
    expect(moment).toMatch(/--ink:\s*var\(--moment-fg\)/);
    expect(moment).not.toMatch(/var\(--night\)|var\(--paper\)|--accent|color-mix/);
  });

  it('has no blue, no yellow and none of the old sticker colours', () => {
    const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/blue|glow|accent-inverse/i);
    expect(code).not.toMatch(/#2f5ff0|#9ed2ff|#dfe7ff|#ffd731|#55db9c|#4da2ff|#5c4ade|#e9ccff/i);
  });
});

describe('the theme lives in the tokens; no blue left in the web app (owner, Q3 2026-12-10)', () => {
  const SRC = join(__dirname, '..');
  const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
    (file) => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file),
  );
  const offenders = (pattern: RegExp) =>
    sources.flatMap((file) =>
      readFileSync(join(SRC, file), 'utf8')
        .split('\n')
        .flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1}`] : [])),
    );

  it('no component queries the OS theme itself: the tokens follow it (light-dark)', () => {
    // Two exceptions: the browser bar's colour pair (layout.tsx `generateViewport`, a <meta media>), and the
    // theme switch, which reads the OS theme only to know what is on screen (switch-theme.ts, one constant).
    expect(offenders(/prefers-color-scheme:\s*dark/).map((at) => at.split(':')[0])).toEqual([
      'app/[locale]/layout.tsx',
      'components/theme/switch-theme.ts',
    ]);
  });

  it('has none of the blue token names or the old blue values', () => {
    expect(
      offenders(
        /blue-deep|blue-ice|glow|accent-inverse|sticker-blue|tone-blue|#2f5ff0|#9ed2ff|#dfe7ff|#4da2ff/i,
      ),
    ).toEqual([]);
  });
});
