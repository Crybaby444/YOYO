import { describe, expect, it } from 'vitest';
import { llmsText } from './llms';

describe('llms.txt', () => {
  const text = llmsText('https://yoyo.rent', [
    { name: 'Tools', url: 'https://yoyo.rent/c/tools' },
    { name: 'Camping', url: 'https://yoyo.rent/c/camping' },
  ]);

  it('opens with the name and a one-line summary, as the llms.txt format asks', () => {
    const [title, , summary] = text.split('\n');
    expect(title).toBe('# Yoyo');
    expect(summary).toMatch(/^> .*rent.*people/i);
  });

  it('links the pages that explain the platform, in every language, and the catalog by category', () => {
    for (const path of ['/how-it-works', '/faq', '/terms', '/lv/how-it-works', '/ru/faq']) {
      expect(text).toContain(`(https://yoyo.rent${path})`);
    }
    // What is Yoyo is merged into the home: its old address is not offered.
    expect(text).not.toContain('what-is-yoyo');
    expect(text).toContain('- [Tools](https://yoyo.rent/c/tools)');
    expect(text).toContain('- [Camping](https://yoyo.rent/c/camping)');
  });

  it('states the rules a deal keeps, from the booking settings', () => {
    expect(text).toMatch(/contract/i);
    expect(text).toMatch(/deposit/i);
    expect(text).toContain('48 hours');
  });

  it('says listings go live at once and moderators act on reports, not that a person checks each one first (T-109)', () => {
    expect(text).not.toMatch(/checked by a person before|before (it|they) goes? live|reviewed before/i);
    expect(text).toMatch(/go live at once/i);
    expect(text).toMatch(/moderators? .*reports?/i);
  });
});
