import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import lv from '../../messages/lv.json';
import ru from '../../messages/ru.json';

const MESSAGES = { en, lv, ru } as const;

vi.mock('next-intl/server', async () => {
  const { createTranslator } = await import('next-intl');
  return {
    getTranslations: async ({ locale, namespace }: { locale: keyof typeof MESSAGES; namespace: string }) =>
      createTranslator({ locale, messages: MESSAGES[locale] as never, namespace: namespace as never }),
  };
});

const { notFoundMetadata } = await import('./not-found-metadata');

describe('notFoundMetadata (S9: the 404 had the home page’s title)', () => {
  it('names the missing page in its language, with the brand, and keeps it out of search', async () => {
    for (const locale of ['en', 'lv', 'ru'] as const) {
      const meta = await notFoundMetadata(locale);
      expect(meta.title).toBe(`${MESSAGES[locale].notFound.title} · Yoyo`);
      expect(meta.description).toBe(MESSAGES[locale].notFound.body);
      expect(meta.robots).toEqual({ index: false, follow: true });
    }
  });

  it('falls back to English for a path that is not a language (/de)', async () => {
    expect((await notFoundMetadata('de')).title).toBe(`${en.notFound.title} · Yoyo`);
  });
});
