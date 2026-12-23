import { describe, expect, it } from 'vitest';
import { formatDayInText } from '../../common/format';
import lv from '../i18n/lv.json';
import { fill } from './texts';

describe('fill', () => {
  it('ends a sentence once when its last value already ends with a full stop (a Latvian date)', () => {
    // Node's own formatter ends a Latvian date with a full stop in one version and without it in another:
    // both forms, and what this Node gives, read the same.
    for (const end of ['24.12.2026.', '24.12.2026', formatDayInText('2026-12-24', 'lv')]) {
      expect(fill('no {start} līdz {end}. Yoyo glabā', { start: '23.12.2026.', end })).toBe(
        'no 23.12.2026. līdz 24.12.2026. Yoyo glabā',
      );
      const texts = (node: unknown): string[] =>
        typeof node === 'string' ? [node] : Object.values(node as object).flatMap(texts);
      for (const text of texts(lv))
        expect(fill(text, { start: '23.12.2026.', end })).not.toMatch(/(?<!\.)\.\.(?!\.)/);
    }
  });

  it('keeps an ellipsis and the full stop after an ordinary value', () => {
    expect(fill('{title}. Next', { title: 'Tent' })).toBe('Tent. Next');
    expect(fill('{title}...', { title: 'Tent' })).toBe('Tent...');
  });
});
