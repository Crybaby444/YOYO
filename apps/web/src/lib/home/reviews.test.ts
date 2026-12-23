import type { PublicReview, ReviewPage } from '@yoyo/shared';
import { describe, expect, it, vi } from 'vitest';
import { catalogItem } from '@/test/catalog';
import { HOME_REVIEWS, HOME_REVIEW_SOURCES, homeReviews } from './reviews';

const review = (id: string, createdAt: string, listingId = 'l1'): PublicReview => ({
  id,
  rating: 5,
  itemRating: 5,
  text: `Review ${id}, a real text.`,
  createdAt,
  author: { id: `a-${id}`, name: `Person ${id}` },
  authorRole: 'RENTER',
  listing: { id: listingId, title: 'Drill' },
});

const page = (items: PublicReview[]): ReviewPage => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 10,
  average: 5,
  breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: items.length },
});

describe('homeReviews (what people say: real public reviews only)', () => {
  it('asks only the listings that have reviews and returns the newest across them', async () => {
    const items = [
      catalogItem({ id: 'none', reviewCount: 0 }),
      catalogItem({ id: 'a', reviewCount: 2 }),
      catalogItem({ id: 'b', reviewCount: 3 }),
    ];
    const load = vi.fn(async (id: string) =>
      id === 'a'
        ? {
            ok: true as const,
            data: page([
              review('a1', '2026-12-10T10:00:00.000Z', 'a'),
              review('a2', '2026-12-01T10:00:00.000Z', 'a'),
            ]),
          }
        : {
            ok: true as const,
            data: page([
              review('b1', '2026-12-12T10:00:00.000Z', 'b'),
              review('b2', '2026-12-05T10:00:00.000Z', 'b'),
              review('b3', '2026-11-20T10:00:00.000Z', 'b'),
            ]),
          },
    );
    const shown = await homeReviews(items, load);
    expect(load.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
    expect(shown.map((r) => r.id)).toEqual(['b1', 'a1', 'b2', 'a2']);
    expect(shown).toHaveLength(HOME_REVIEWS);
  });

  it('is empty when fewer than three reviews exist, so the block is hidden', async () => {
    const items = [catalogItem({ id: 'a', reviewCount: 2 })];
    const load = async () => ({
      ok: true as const,
      data: page([review('a1', '2026-12-10T10:00:00.000Z'), review('a2', '2026-12-01T10:00:00.000Z')]),
    });
    expect(await homeReviews(items, load)).toEqual([]);
    expect(await homeReviews([], load)).toEqual([]);
  });

  it('skips a listing whose reviews did not load, and asks at most a few listings', async () => {
    const items = Array.from({ length: 20 }, (_, i) => catalogItem({ id: `l${i}`, reviewCount: 1 }));
    const load = vi.fn(async (id: string) =>
      id === 'l0'
        ? { ok: false as const, status: 500 }
        : {
            ok: true as const,
            data: page([review(`r-${id}`, `2026-12-0${(Number(id.slice(1)) % 9) + 1}T10:00:00.000Z`, id)]),
          },
    );
    const shown = await homeReviews(items, load);
    expect(load).toHaveBeenCalledTimes(HOME_REVIEW_SOURCES);
    expect(shown.map((r) => r.id)).not.toContain('r-l0');
    expect(shown).toHaveLength(HOME_REVIEWS);
  });
});
