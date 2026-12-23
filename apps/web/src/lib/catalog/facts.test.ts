import type { CatalogItem, CategoryNode } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import {
  categoryFacts,
  districtHref,
  districtName,
  FACTS_MAX_PAGES,
  factsPages,
  otherCategories,
} from './facts';

/** A catalog item as the API sends it; only what the facts read is varied. */
const item = (
  id: string,
  dailyCents: number,
  depositCents: number,
  district: string | null,
  city: string | null = 'Rīga',
): CatalogItem => ({
  id,
  title: id,
  dailyCents,
  weeklyDiscountPercent: 0,
  depositCents,
  condition: null,
  city,
  district,
  country: 'LV',
  categoryId: 'c1',
  cover: null,
  ownerId: 'o1',
  contentLocale: 'lv',
  publishedAt: null,
  rating: null,
  reviewCount: 0,
  demo: false,
  ownerVerified: false,
  photoCount: 1,
});

const node = (id: string, slug: string, children: CategoryNode[] = []): CategoryNode =>
  ({
    id,
    slug,
    slugs: { en: slug, lv: `${slug}-lv`, ru: `${slug}-ru` },
    names: { en: slug.toUpperCase(), lv: slug, ru: slug },
    children,
  }) as unknown as CategoryNode;

describe('category facts', () => {
  const items = [
    item('a', 300, 0, 'Centrs'),
    item('b', 500, 2000, 'Teika'),
    item('c', 800, 0, 'Centrs'),
    item('d', 1200, 5000, null),
    item('e', 1500, 0, 'centrs'),
  ];

  it('answers every row when all the items are in hand', () => {
    expect(categoryFacts(items, 5)).toEqual({
      total: 5,
      lowestCents: 300,
      withoutDeposit: 3,
      districts: [
        { name: 'Centrs', slug: 'centrs', city: 'riga', cityName: 'Rīga', count: 3 },
        { name: 'Teika', slug: 'teika', city: 'riga', cityName: 'Rīga', count: 1 },
      ],
    });
  });

  it('takes the lowest price whatever order the items come in', () => {
    expect(categoryFacts([...items].reverse(), 5)?.lowestCents).toBe(300);
  });

  it('leaves out the rows it cannot count when only some of the items are in hand', () => {
    expect(categoryFacts(items, 240)).toEqual({
      total: 240,
      lowestCents: 300,
      withoutDeposit: null,
      districts: null,
    });
  });

  it("names the page's city as its items write it, so a new town needs no other list", () => {
    expect(categoryFacts(items, 5, 'riga')?.place).toBe('Rīga');
    expect(categoryFacts(items, 240, 'riga')?.place).toBe('Rīga');
    expect(categoryFacts(items, 5)?.place).toBeUndefined();
    expect(categoryFacts(items, 5, 'jelgava')?.place).toBeUndefined();
  });

  it('is nothing when the category has no items', () => {
    expect(categoryFacts([], 0)).toBeNull();
  });

  it('sorts districts by count, then by name', () => {
    const facts = categoryFacts(
      [item('a', 100, 0, 'Teika'), item('b', 100, 0, 'Agenskalns'), item('c', 100, 0, 'Teika')],
      3,
    );
    expect(facts?.districts?.map((d) => d.slug)).toEqual(['teika', 'agenskalns']);
  });

  it('keeps the same district name in two cities apart', () => {
    const facts = categoryFacts(
      [item('a', 100, 0, 'Centrs', 'Rīga'), item('b', 100, 0, 'Centrs', 'Jelgava')],
      2,
    );
    expect(facts?.districts).toEqual([
      { name: 'Centrs', slug: 'centrs', city: 'jelgava', cityName: 'Jelgava', count: 1 },
      { name: 'Centrs', slug: 'centrs', city: 'riga', cityName: 'Rīga', count: 1 },
    ]);
  });
});

describe('pages to read for the facts', () => {
  it('reads every page of a small category and stops at the cap', () => {
    expect(factsPages(0, 24)).toBe(0);
    expect(factsPages(5, 24)).toBe(1);
    expect(factsPages(25, 24)).toBe(2);
    expect(factsPages(10_000, 24)).toBe(FACTS_MAX_PAGES);
  });
});

describe('links at the foot', () => {
  it('names the city beside the district on the country view, so two Centrs never read the same', () => {
    const facts = categoryFacts(
      [item('a', 100, 0, 'Centrs', 'Rīga'), item('b', 100, 0, 'Centrs', 'Jelgava')],
      2,
    );
    const names = facts!.districts!.map((d) => districtName(d, false));
    expect(names).toEqual(['Centrs, Jelgava', 'Centrs, Rīga']);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps the bare district name on a city page', () => {
    expect(
      districtName({ name: 'Centrs', slug: 'centrs', city: 'riga', cityName: 'Rīga', count: 2 }, true),
    ).toBe('Centrs');
    expect(districtName({ name: 'Centrs', slug: 'centrs', count: 2 }, false)).toBe('Centrs');
  });

  it('points a district at the category with its city and district', () => {
    expect(districtHref('/c/tools', { name: 'Centrs', slug: 'centrs', city: 'riga', count: 2 })).toBe(
      '/c/tools?city=riga&district=centrs',
    );
    expect(districtHref('/c/tools', { name: 'Centrs', slug: 'centrs', count: 2 })).toBe(
      '/c/tools?district=centrs',
    );
  });

  it('lists the other top categories that have items (their subcategories counted), in the page city', () => {
    const tools = node('t', 'tools', [node('t1', 'drills')]);
    const tree = [tools, node('g', 'garden'), node('s', 'sport'), node('e', 'empty')];
    // Items are counted where they are listed (the leaf): a root holds its subcategories' items.
    const counts = { t1: 4, g: 2, s: 1 };
    expect(otherCategories(tree, 'drills', counts, 'en', 'riga')).toEqual([
      { label: 'GARDEN', href: '/c/garden?city=riga' },
      { label: 'SPORT', href: '/c/sport?city=riga' },
    ]);
    expect(otherCategories(tree, 'garden', counts, 'lv').map((c) => c.href)).toEqual([
      '/c/tools-lv',
      '/c/sport-lv',
    ]);
  });
});
