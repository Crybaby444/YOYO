import { describe, expect, it } from 'vitest';
import { capsEm, displayFit, GLYPH_EM, longestWord, phoneFit, titleLine } from './display-fit';

describe('longestWord', () => {
  it('counts the letters of the longest word', () => {
    expect(longestWord('Почта подтверждена')).toBe(12);
    expect(longestWord('Sign in')).toBe(4);
  });

  it('lets a word break after its hyphen, as browsers do', () => {
    expect(longestWord('E-pasts')).toBe(5);
    expect(longestWord('yo-yo sticker-book')).toBe(8); // "sticker-": the hyphen stays on the line
  });

  it('counts letters with diacritics once, whether composed or not', () => {
    expect(longestWord('Reģistrēties')).toBe(12);
    expect(longestWord('Reģistrēties'.normalize('NFD'))).toBe(12);
  });

  it('is at least 1 for empty text', () => {
    expect(longestWord('')).toBe(1);
    expect(longestWord('   ')).toBe(1);
  });
});

describe('displayFit', () => {
  it('hands the longest word and the size range to the CSS utility', () => {
    expect(displayFit('Почта подтверждена', { max: '2.75rem' })).toEqual({
      '--fit-chars': 12,
      '--fit-max': '2.75rem',
    });
    expect(displayFit('404', { min: '3rem', max: '10rem' })).toEqual({
      '--fit-chars': 3,
      '--fit-min': '3rem',
      '--fit-max': '10rem',
    });
  });
});

describe('capsEm', () => {
  it('adds up the capitals of the piece, with one percent of room', () => {
    expect(capsEm('It', 'en')).toBeCloseTo((GLYPH_EM['I']! + GLYPH_EM['T']!) * 1.01, 6);
    // Set in capitals as CSS does, so "back." and "BACK." are as wide.
    expect(capsEm('back.', 'en')).toBeCloseTo(capsEm('BACK.', 'en'), 6);
  });

  it('knows the Latvian and Cyrillic capitals, and takes an unknown glyph as the widest', () => {
    expect(capsEm('Ž', 'lv')).toBeCloseTo(GLYPH_EM['Ž']! * 1.01, 6);
    expect(capsEm('щ', 'ru')).toBeCloseTo(GLYPH_EM['Щ']! * 1.01, 6);
    expect(capsEm('Ω', 'en')).toBeCloseTo(0.68 * 1.01, 6);
  });

  it('counts a letter with a diacritic once, composed or not', () => {
    expect(capsEm('tuvumā'.normalize('NFD'), 'lv')).toBeCloseTo(capsEm('tuvumā', 'lv'), 6);
  });
});

describe('displayFit with a locale', () => {
  it('takes the longest word by its own capitals, so a word of thin letters is set larger', () => {
    const wide = displayFit('Политика конфиденциальности', { max: '6rem', locale: 'ru' }) as Record<
      string,
      unknown
    >;
    expect(wide['--fit-em']).toBe(1);
    expect(Number(wide['--fit-chars'])).toBeCloseTo(capsEm('конфиденциальности', 'ru'), 1);
    const thin = displayFit('illi', { max: '6rem', locale: 'en' }) as Record<string, unknown>;
    expect(Number(thin['--fit-chars'])).toBeLessThan(4 * 0.6);
  });
});

describe('phoneFit', () => {
  const at = (text: string, display = true) =>
    phoneFit(text, { min: '1rem', max: '2rem', locale: 'ru', display }) as Record<string, string | number>;

  it('sizes a title by its longest word as drawn, not by its length', () => {
    expect(Number(at('Перфоратор с пылеулавливателем')['--fit-w'])).toBeCloseTo(
      capsEm('пылеулавливателем', 'ru'),
      1,
    );
    expect(at('Газонокосилка-робот')['--fit-w']).toBe(at('Газонокосилка-')['--fit-w']);
    expect(Number(at('Дрель', false)['--fit-w'])).toBeCloseTo(3.1);
  });

  it('gives the marks of Latvian and Russian capitals their room, on a page of any language', () => {
    expect(titleLine('Perforators ar putekļu nosūcēju')).toBe(1.08);
    expect(titleLine('Darījums: Электрическая газонокосилка')).toBe(1.08);
    expect(titleLine('Электрическая газонокосилка')).toBe(1);
    expect(titleLine('Drill', 0.88)).toBe(0.88);
  });
});
