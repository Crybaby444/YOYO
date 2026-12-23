import type { CategoryCounts, CategoryNode } from '@yoyo/shared';

/** How many category tiles "What people rent" shows: two rows of four on a laptop. */
export const HOME_CATEGORY_COUNT = 8;

export type HomeCategoryTile = {
  node: CategoryNode;
  /** Items in the category and its subcategories; null when the counts did not load. */
  count: number | null;
  /** The newest public listing's first photo (card size), as the catalog already gives it; else none. */
  cover: string | null;
};

const own = (node: CategoryNode, counts: Record<string, number>): number =>
  (counts[node.id] ?? 0) + node.children.reduce((sum, child) => sum + own(child, counts), 0);

/**
 * "What people rent" on the home: the top-level categories that hold the most items,
 * fullest first, ties in the tree's order, the empty ones last so the shelf is always full. The cover is the
 * catalog's own (`GET /catalog/category-counts` → `covers`, newest first); no extra request is made for it.
 */
export function homeCategories(
  tree: readonly CategoryNode[],
  overview: CategoryCounts | undefined,
  limit = HOME_CATEGORY_COUNT,
): HomeCategoryTile[] {
  const counts = overview?.counts;
  return tree
    .map((node, order) => ({ node, order, count: counts ? own(node, counts) : null }))
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.order - b.order)
    .slice(0, limit)
    .map(({ node, count }) => ({ node, count, cover: overview?.covers?.[node.id]?.[0]?.card ?? null }));
}
