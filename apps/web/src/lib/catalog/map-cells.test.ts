import type { MapPin } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import { cellKey, cellsByItem, cheapestCents, mapSearch } from './map-cells';
import { parseCatalogParams, toApiQuery } from './params';

const pin = (lat: number, lng: number, items: [string, number][], count = items.length): MapPin => ({
  lat,
  lng,
  count,
  items: items.map(([id, dailyCents]) => ({ id, title: id, dailyCents, cover: null })),
});

describe('map cells', () => {
  it('names a cell by its middle', () => {
    expect(cellKey(pin(56.955, 24.105, [['a', 900]]))).toBe('56.955,24.105');
  });

  it('finds the cell of each item the map knows', () => {
    const pins = [
      pin(56.955, 24.105, [
        ['a', 900],
        ['b', 1200],
      ]),
      pin(56.945, 24.115, [['c', 500]]),
    ];
    expect(cellsByItem(pins)).toEqual(
      new Map([
        ['a', '56.955,24.105'],
        ['b', '56.955,24.105'],
        ['c', '56.945,24.115'],
      ]),
    );
  });

  it('takes the lowest price of a cell', () => {
    expect(
      cheapestCents(
        pin(1, 2, [
          ['a', 1500],
          ['b', 900],
          ['c', 1200],
        ]),
      ),
    ).toBe(900);
  });

  it('asks the map with the same query as the list, without the page', () => {
    const query = toApiQuery(parseCatalogParams(new URLSearchParams('q=drill&price_max=20&page=3')), 'tools');
    const search = mapSearch({ ...query, country: 'LV' });
    expect(search).toEqual({ q: 'drill', priceMax: '2000', category: 'tools', country: 'LV' });
  });
});
