import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { LOCALES } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import { alt as ogAlt } from '../app/[locale]/opengraph-image';
import { llmsText } from './llms';
import { manifestFor } from './pwa/manifest';

/**
 * The site does not know where a visitor is, so no text promises things "nearby" (owner): say
 * Riga / Latvia or nothing. The word stays only where it means a real distance to the item itself
 * (the listing rules "no smoking near the item", "pets near the item are fine").
 */
const PROMISE =
  /\b(nearby|near you|around you|neighbou?rs?)\b|tuvumā|tuvu jums|kaimiņ|рядом|поблизости|сосед/i;
const ALLOWED = [/lietas tuvumā/, /mājdzīvnieku tuvumā/, /рядом с вещью/, /рядом с животными/];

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

const promises = (texts: [string, string][]) =>
  texts
    .filter(([, text]) => PROMISE.test(text) && !ALLOWED.some((ok) => ok.test(text)))
    .map(([where, text]) => `${where}: ${text}`);

describe('no "nearby" promise', () => {
  it('in any message of any namespace', () => {
    const texts = jsonFiles(MESSAGES).flatMap((file) =>
      leaves(JSON.parse(readFileSync(file, 'utf8')), file.slice(MESSAGES.length + 1)),
    );
    expect(texts.length).toBeGreaterThan(1000);
    expect(promises(texts)).toEqual([]);
  });

  it('in the installed app’s name and description', () => {
    for (const locale of LOCALES) {
      const m = manifestFor(locale);
      expect(promises([[`manifest.${locale}`, `${m.name} ${m.short_name} ${m.description}`]])).toEqual([]);
    }
  });

  it('in llms.txt and the share image’s alt text', () => {
    expect(promises([['llms.txt', llmsText('https://yoyo.rent', [])]])).toEqual([]);
    expect(promises([['og.alt', ogAlt]])).toEqual([]);
  });
});
