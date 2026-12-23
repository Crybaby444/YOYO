import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCategories } from '@/lib/catalog/server-api';
import { GET as llms } from '@/app/llms.txt/route';
import { xmlResponse } from './sitemaps';

vi.mock('@/lib/catalog/server-api', () => ({ loadCategories: vi.fn() }));

describe('answers made while the API is away are not kept', () => {
  afterEach(() => vi.mocked(loadCategories).mockReset());

  it('a sitemap that could not be made is not stored; a good one is, for an hour', () => {
    expect(xmlResponse('<urlset/>', 503).headers.get('cache-control')).toBe('no-store');
    expect(xmlResponse('<urlset/>').headers.get('cache-control')).toBe('public, max-age=0, s-maxage=3600');
  });

  it('llms.txt without its categories is not stored', async () => {
    vi.mocked(loadCategories).mockResolvedValue({ ok: false, status: 0 });
    expect((await llms()).headers.get('cache-control')).toBe('no-store');
    vi.mocked(loadCategories).mockResolvedValue({ ok: true, data: [] });
    expect((await llms()).headers.get('cache-control')).toBe('public, max-age=3600');
  });
});
