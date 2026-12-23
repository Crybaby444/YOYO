import { describe, expect, it } from 'vitest';
import { catalogSearch, filterCount, hasFilters, parseCatalogParams, toApiQuery } from './params';

const parse = (search: string) => parseCatalogParams(new URLSearchParams(search));

describe('parseCatalogParams', () => {
  it('reads only the W03 parameters (an old `view=map` link just shows the list)', () => {
    expect(
      parse(
        'q=drill&price_min=5&price_max=20&from=2026-12-01&to=2026-12-03&city=riga&sort=price_asc&view=map&page=2&utm_source=x&gclid=y',
      ),
    ).toEqual({
      q: 'drill',
      priceMin: 5,
      priceMax: 20,
      from: '2026-12-01',
      to: '2026-12-03',
      city: 'riga',
      sort: 'price_asc',
      page: 2,
    });
  });

  it('drops a broken parameter and keeps the rest', () => {
    expect(parse('price_min=abc&city=riga')).toEqual({ city: 'riga', page: 1 });
    expect(parse('from=2026-12-01')).toEqual({ page: 1 });
    expect(parse('from=2026-12-05&to=2026-12-01')).toEqual({ page: 1 });
    expect(parse('from=2026-02-30&to=2026-03-02')).toEqual({ page: 1 });
    expect(parse('price_min=50&price_max=10')).toEqual({ priceMin: 50, page: 1 });
    expect(parse('sort=cheapest&page=0&city=Riga&view=grid')).toEqual({ page: 1 });
  });
});

describe('catalogSearch', () => {
  it('writes defaults out and resets the page when a filter changes', () => {
    const params = parse('page=3&city=riga');
    expect(catalogSearch(params, { priceMax: 20 })).toBe('?price_max=20&city=riga');
    expect(catalogSearch(params, { page: 4 })).toBe('?city=riga&page=4');
    expect(catalogSearch(parse('sort=new&view=list'))).toBe('?sort=new');
    expect(catalogSearch(parse(''))).toBe('');
    expect(catalogSearch(parse('view=map&q=dril'), { q: 'drill' })).toBe('?q=drill');
  });

  it('gives one selection one address whatever order it was typed in', () => {
    expect(catalogSearch(parse('city=riga&q=x'))).toBe(catalogSearch(parse('q=x&city=riga')));
  });
});

describe('district (T-100: the District pill, the city inside it)', () => {
  it('reads and writes a district slug after the city, and counts city and district as one filter', () => {
    const params = parse('district=centrs&city=riga&q=drill');
    expect(params).toEqual({ q: 'drill', city: 'riga', district: 'centrs', page: 1 });
    expect(catalogSearch(params)).toBe('?q=drill&city=riga&district=centrs');
    expect(parse('district=Centrs!')).toEqual({ page: 1 });
    expect(filterCount(params)).toBe(1);
    expect(hasFilters(parse('district=centrs'))).toBe(true);
    expect(toApiQuery(params)).toEqual({ page: 1, q: 'drill', city: 'riga', district: 'centrs' });
  });
});

describe('filters', () => {
  it('knows what narrows the results', () => {
    expect(hasFilters(parse('page=2'))).toBe(false);
    expect(hasFilters(parse('sort=new'))).toBe(true);
    expect(hasFilters(parse('view=map'))).toBe(false);
    expect(filterCount(parse('price_min=1&price_max=5&from=2026-12-01&to=2026-12-02&sort=price_asc'))).toBe(
      2,
    );
  });

  it('turns euros into the API’s cents and dates into start and end', () => {
    expect(
      toApiQuery(parse('price_min=5&price_max=20&from=2026-12-01&to=2026-12-03&page=2'), 'tools'),
    ).toEqual({
      page: 2,
      category: 'tools',
      priceMin: 500,
      priceMax: 2000,
      start: '2026-12-01',
      end: '2026-12-03',
    });
  });
});
