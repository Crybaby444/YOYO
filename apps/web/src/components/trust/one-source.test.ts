import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * One source of Yoyo's promises: every promise sentence lives under `trust.*` in
 * messages/<locale>.json and nowhere else — not in another namespace or message file, and not typed
 * into a component. A page that wants a promise renders <TrustRows>.
 */
const WEB = join(__dirname, '..', '..', '..');
const MESSAGES = join(WEB, 'messages');
const SRC = join(WEB, 'src');

type Tree = { [key: string]: string | Tree };

/** Every leaf as [dotted path, text]. */
function leaves(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [[`${prefix}${key}`, value]] : leaves(value, `${prefix}${key}.`),
  );
}

/** Lower case, one space, no closing full stop: so a copy differing only in those is still caught. */
const normal = (text: string) =>
  text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!…]+$/, '');

const messageFiles = readdirSync(MESSAGES, { recursive: true, encoding: 'utf8' })
  .filter((file) => /(^|\/)(en|lv|ru)\.json$/.test(file))
  .map((file) => ({ file, tree: JSON.parse(readFileSync(join(MESSAGES, file), 'utf8')) as Tree }));

/** The promise sentences: titles, quiet lines and the one-line promise (not the link's label). */
const promiseSentences = messageFiles
  .filter(({ file }) => /^(en|lv|ru)\.json$/.test(file))
  .flatMap(({ file, tree }) =>
    leaves((tree['trust'] as Tree | undefined) ?? {}, 'trust.')
      .filter(([path]) => /^trust\.(promises\.\w+\.(title|body)|line\.text)$/.test(path))
      .map(([path, text]) => ({ file, path, text: normal(text) })),
  );

/** `needle` (a normalised promise) appears anywhere in `haystack`. */
function contains(haystack: string, needle: string): boolean {
  return normal(haystack).includes(needle);
}

describe('trust promises have one source', () => {
  it('finds the promise sentences under trust.* in all three languages', () => {
    for (const locale of ['en', 'lv', 'ru'])
      expect(promiseSentences.filter(({ file }) => file === `${locale}.json`).length).toBeGreaterThanOrEqual(
        13,
      );
  });

  it('no message outside trust.* repeats a promise sentence', () => {
    const copies = messageFiles.flatMap(({ file, tree }) =>
      leaves(tree)
        .filter(([path]) => !(/^(en|lv|ru)\.json$/.test(file) && path.startsWith('trust.')))
        .flatMap(([path, text]) =>
          promiseSentences
            .filter((promise) => contains(text, promise.text))
            .map((promise) => `${file} ${path} repeats ${promise.path}`),
        ),
    );
    expect(copies).toEqual([]);
  });

  it('no component types a promise sentence in', () => {
    const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /\.(tsx?|mdx?)$/.test(file) && !/\.test\.tsx?$/.test(file),
    );
    const copies = sources.flatMap((file) => {
      const code = readFileSync(join(SRC, file), 'utf8');
      return promiseSentences
        .filter((promise) => contains(code, promise.text))
        .map((promise) => `${relative(WEB, join(SRC, file))} repeats ${promise.path}`);
    });
    expect(copies).toEqual([]);
  });

  it('catches a copy (the check itself works)', () => {
    const sample = promiseSentences.find(({ file }) => file === 'en.json')!;
    expect(contains(`Good to know: ${sample.text.toUpperCase()}.`, sample.text)).toBe(true);
    expect(contains('Something else entirely', sample.text)).toBe(false);
  });
});
