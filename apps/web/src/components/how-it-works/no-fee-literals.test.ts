import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCALES } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import siteEn from '../../../messages/site/en.json';
import siteLv from '../../../messages/site/lv.json';
import siteRu from '../../../messages/site/ru.json';
import { FAQ_STAGES, HOW_IT_WORKS_FAQ } from '@/lib/faq';

/**
 * The fee (`fees.servicePercent`, 10 today) and the free first days (`fees.welcomeDays`, 30 today) are
 * settings: How it works quotes them, never types them. No 10 or 30 may sit in the page's code or
 * in any text it shows, so changing the setting changes the page.
 */
const LITERAL = /(?<![\d.])(10|30)(?![\d.])/;

const SRC = join(__dirname, '..', '..');
const code = [
  ...readdirSync(__dirname)
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join(__dirname, file)),
  join(SRC, 'app', '[locale]', 'how-it-works', 'page.tsx'),
];

const site = { en: siteEn, lv: siteLv, ru: siteRu } as const;

type Tree = { [key: string]: string | Tree };
const leaves = (tree: Tree, prefix = ''): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [[`${prefix}${key}`, value]] : leaves(value, `${prefix}${key}.`),
  );

describe('How it works quotes the fee settings, never a number', () => {
  it('has the page code to check', () => {
    expect(code.length).toBeGreaterThanOrEqual(3);
  });

  it.each(code.map((file) => [file.split('/src/')[1]!, file]))('%s has no literal 10 or 30', (_, file) => {
    const offenders = readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => LITERAL.test(line.replace(/\b(?:[a-z-]+:)*[a-z-]+-\[?[\d.]+(?:px|rem)?\]?/g, '')));
    expect(offenders).toEqual([]);
  });

  it.each(LOCALES)('its texts and the questions it shows have no literal 10 or 30 in %s', (locale) => {
    const texts = leaves(site[locale].howItWorksPage as Tree, 'howItWorksPage.');
    const questions = HOW_IT_WORKS_FAQ.flatMap((stage) =>
      FAQ_STAGES[stage].flatMap((key) =>
        leaves(site[locale].faq.questions[key] as unknown as Tree, `faq.questions.${key}.`),
      ),
    );
    expect(texts.length).toBeGreaterThan(20);
    expect([...texts, ...questions].filter(([, text]) => LITERAL.test(text))).toEqual([]);
  });
});
