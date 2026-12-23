import { describe, expect, it } from 'vitest';
import { declutter, type PlacedCell } from './map-declutter';

/** A cell at a screen point (the pill's middle). */
const at = (key: string, x: number, y: number, count = 1, cents = 1000): PlacedCell => ({
  key,
  x,
  y,
  count,
  cents,
});

const boxes = (cells: PlacedCell[], widthOf: (count: number) => number) =>
  declutter(cells, (group) => ({ width: widthOf(group.count), height: 26 }));

const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

describe('declutter (T-101 rework)', () => {
  it('leaves pills that do not touch as they are', () => {
    const groups = boxes([at('a', 0, 0), at('b', 100, 0), at('c', 0, 100)], () => 50);
    expect(groups.map((g) => g.keys)).toEqual([['a'], ['b'], ['c']]);
    expect(groups[1]).toMatchObject({ x: 100, y: 0, count: 1, cents: 1000 });
  });

  it('merges pills that would cover each other: counts add up, the lowest price stays', () => {
    const groups = boxes([at('a', 0, 0, 1, 900), at('b', 30, 5, 3, 1200), at('c', 300, 0)], () => 50);
    const merged = groups.find((g) => g.keys.length === 2)!;
    expect(merged.keys.sort()).toEqual(['a', 'b']);
    expect(merged.count).toBe(4);
    expect(merged.cents).toBe(900);
    // At the middle of its cells, weighted by how many items each has.
    expect(merged.x).toBeCloseTo(22.5);
    expect(groups).toHaveLength(2);
  });

  it('keeps merging until no two pills overlap, even when a merged pill grows', () => {
    // A chain: each one touches only its neighbour, and the merged label is wider than one.
    const cells = Array.from({ length: 12 }, (_, i) => at(`k${i}`, i * 35, (i % 3) * 10));
    const groups = boxes(cells, (count) => (count > 1 ? 80 : 40));
    const placed = groups.map((g) => ({ x: g.x, y: g.y, w: g.count > 1 ? 80 : 40, h: 26 }));
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) expect(overlap(placed[i]!, placed[j]!)).toBe(false);
    expect(groups.flatMap((g) => g.keys).sort()).toEqual(cells.map((c) => c.key).sort());
  });
});
