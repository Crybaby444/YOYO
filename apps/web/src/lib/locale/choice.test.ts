import { afterEach, describe, expect, it } from 'vitest';
import { LOCALE_COOKIE_MAX_AGE, writeLocaleChoice } from './choice';

afterEach(() => {
  document.cookie = 'NEXT_LOCALE=; path=/; max-age=0';
});

describe('the NEXT_LOCALE cookie', () => {
  it('is empty until a language is chosen, then keeps it for a year', () => {
    expect(document.cookie).not.toContain('NEXT_LOCALE');
    writeLocaleChoice('ru');
    expect(document.cookie).toContain('NEXT_LOCALE=ru');
    expect(LOCALE_COOKIE_MAX_AGE).toBe(31_536_000);
  });
});
