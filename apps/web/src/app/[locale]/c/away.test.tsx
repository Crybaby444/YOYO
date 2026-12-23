import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@/lib/catalog/server-api';
import CategoriesPage from './page';
import CategoryPage, { generateMetadata } from './[slug]/page';

vi.mock('next-intl/server', () => ({
  getTranslations: async () => Object.assign((key: string) => key, { has: () => false }),
  setRequestLocale: () => {},
}));
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('@/lib/country/server', () => ({ currentCountry: async () => 'LV' }));
vi.mock('@/lib/catalog/server-api', async (original) => ({
  ...(await original<object>()),
  loadCategories: vi.fn(),
  loadCategoryFacts: vi.fn(),
  loadCategoryOverview: vi.fn(),
  loadPlaces: vi.fn(),
  loadSearch: vi.fn(),
}));

const NO_ANSWER = { ok: false, status: 0 } as const;
const node = {
  id: '1',
  slug: 'tools',
  slugs: { en: 'tools', lv: 'instrumenti', ru: 'instrumenty' },
  names: { en: 'Tools', lv: 'Instrumenti', ru: 'Инструменты' },
  attributes: [],
  children: [],
} as never;
const index = { params: Promise.resolve({ locale: 'en' }) };
const category = (slug = 'tools') => ({
  params: Promise.resolve({ locale: 'en', slug }),
  searchParams: Promise.resolve({}),
});

describe('catalog pages while the API is away', () => {
  beforeEach(() => {
    vi.mocked(api.loadCategories).mockResolvedValue(NO_ANSWER);
    vi.mocked(api.loadCategoryOverview).mockResolvedValue(undefined);
    vi.mocked(api.loadCategoryFacts).mockReset().mockResolvedValue(undefined);
    vi.mocked(api.loadPlaces).mockResolvedValue(NO_ANSWER);
    vi.mocked(api.loadSearch).mockReset().mockResolvedValue(NO_ANSWER);
  });

  it('a category we could not ask about is an error, never a 404', async () => {
    await expect(CategoryPage(category())).rejects.toThrow(/could not be loaded/);
    expect(await generateMetadata(category())).toEqual({});
  });

  it('a category the tree does not have stays a 404', async () => {
    vi.mocked(api.loadCategories).mockResolvedValue({ ok: true, data: [node] });
    await expect(CategoryPage(category('no-such-thing'))).rejects.toThrow('NOT_FOUND');
  });

  it('is not told to leave the index because its items could not be counted', async () => {
    vi.mocked(api.loadCategories).mockResolvedValue({ ok: true, data: [node] });
    expect((await generateMetadata(category())).robots).toEqual({ index: true, follow: true });
    // Nothing else is asked of an API that has just not answered.
    expect(api.loadSearch).toHaveBeenCalledTimes(1);
    expect(api.loadCategoryFacts).not.toHaveBeenCalled();
  });

  it('the catalog without its categories is an error, and does not wait for a second answer', async () => {
    await expect(CategoriesPage(index)).rejects.toThrow(/could not be loaded/);
    expect(api.loadSearch).not.toHaveBeenCalled();
  });
});
