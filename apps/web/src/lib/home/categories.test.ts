import type { CategoryNode } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import { HOME_CATEGORY_COUNT, homeCategories } from './categories';

const node = (id: string, children: CategoryNode[] = []): CategoryNode => ({
  id,
  slug: id,
  slugs: { en: id, lv: `${id}-lv`, ru: `${id}-ru` },
  sticker: 'blue',
  icon: 'plug',
  names: { en: id, lv: id, ru: id },
  attributes: [],
  children,
});

const tree = [
  node('a', [node('a1'), node('a2')]),
  node('b'),
  node('c', [node('c1')]),
  ...Array.from({ length: 8 }, (_, i) => node(`z${i}`)),
];

describe('the home’s category tiles', () => {
  it('shows eight top categories, the fullest first (their subcategories added up), ties in the tree’s order', () => {
    const tiles = homeCategories(tree, { counts: { a1: 2, a2: 3, b: 1, c1: 9, z3: 1 } });
    expect(HOME_CATEGORY_COUNT).toBe(8);
    expect(tiles).toHaveLength(8);
    expect(tiles.map((t) => [t.node.id, t.count])).toEqual([
      ['c', 9],
      ['a', 5],
      ['b', 1],
      ['z3', 1],
      ['z0', 0],
      ['z1', 0],
      ['z2', 0],
      ['z4', 0],
    ]);
  });

  it('covers a tile with the newest listing’s first photo the catalog already gives, else none', () => {
    const tiles = homeCategories(tree, {
      counts: { a1: 1, b: 1 },
      covers: {
        a: [
          { thumb: 'a-thumb', card: 'a-card' },
          { thumb: 'old', card: 'old-card' },
        ],
        b: [],
      },
    });
    expect(tiles.find((t) => t.node.id === 'a')!.cover).toBe('a-card');
    expect(tiles.find((t) => t.node.id === 'b')!.cover).toBeNull();
  });

  it('still lists the categories when the counts did not load (no numbers, no covers)', () => {
    const tiles = homeCategories(tree, undefined);
    expect(tiles.map((t) => t.node.id).slice(0, 3)).toEqual(['a', 'b', 'c']);
    expect(tiles.every((t) => t.count === null && t.cover === null)).toBe(true);
  });
});
