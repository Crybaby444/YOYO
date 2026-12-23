import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * No padding (owner, 2026-12-18): once a text says who pays, nobody else pays, so no line says the
 * owner pays nothing; and the calendar already makes you pick whole days, so no line tells you to.
 */
const PADDING = [
  /\bpays? nothing\b/i,
  /\bpay no fee\b/i,
  /\b(pick|choose) whole days\b/i,
  /nemaksā neko|nemaksājat neko|izvēlieties veselas dienas/i,
  /ничего не платит|не платите сбор|выберите целые дни/i,
];

const MESSAGES = join(__dirname, '../../messages');

function jsonFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? jsonFiles(path) : name.endsWith('.json') ? [path] : [];
  });
}

function leaves(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}

describe('no padding lines', () => {
  it('no message says the owner pays nothing or tells you to pick whole days', () => {
    const texts = jsonFiles(MESSAGES).flatMap((file) =>
      leaves(JSON.parse(readFileSync(file, 'utf8')), file.slice(MESSAGES.length + 1)),
    );
    expect(texts.length).toBeGreaterThan(1000);
    const found = texts
      .filter(([, text]) => PADDING.some((pattern) => pattern.test(text)))
      .map(([where, text]) => `${where}: ${text}`);
    expect(found).toEqual([]);
  });

  it('catches such a line (the check itself works)', () => {
    for (const sample of [
      'Lenders pay nothing.',
      'Pick whole days.',
      'Iznomātājs nemaksā neko.',
      'Выберите целые дни.',
    ])
      expect(
        PADDING.some((pattern) => pattern.test(sample)),
        sample,
      ).toBe(true);
    expect(PADDING.some((pattern) => pattern.test('Renters pay 10% on top of the rent.'))).toBe(false);
  });
});
