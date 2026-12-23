import { currentCountry } from '@/lib/country/server';
import { createApiClient } from '@yoyo/api-client';
import type {
  CatalogPage,
  CatalogQuery,
  CategoryCounts,
  CategoryNode,
  ItemDetail,
  PeopleResponse,
  PlacesResponse,
  PublicProfile,
  ReviewPage,
  SitemapResponse,
} from '@yoyo/shared';
import { CATALOG_PAGE_SIZE } from '@yoyo/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { resolveApiUrl } from '@/lib/api-url';
import { inTime } from '@/lib/in-time';
import { categoryFacts, factsPages, type CategoryFacts } from './facts';
import { toApiSearch } from './params';
import { isCurrentTree } from './tree-shape';

/** An answer of the API on the server: the data, or the status it failed with (0: no answer in time). */
export type Loaded<T> = { ok: true; data: T } | { ok: false; status: number };

/** The API did not answer or broke: the page's data is unknown, which is not "there is none". */
export const isAway = (loaded: Loaded<unknown>): boolean =>
  !loaded.ok && (loaded.status === 0 || loaded.status >= 500);

/**
 * How long a page waits for the API. A database that slept needs a few seconds before its first answer. In
 * production the API gives it 10 (DB_CONNECT_TIMEOUT_MS in render.yaml; 5 by default) before it answers 500; a page
 * does not wait that long: a person reads sooner that something broke, and can try again.
 */
const TIMEOUT_MS = 6000;

/**
 * The addresses that gave no answer in time, per visitor's request: Next draws a failed page a second time
 * within the same request, and that drawing must not wait for the whole limit again. Kept per request, so one
 * visitor's wait never answers for the next one, who may already find the API awake.
 */
const silentIn = new WeakMap<object, Set<string>>();

/** `request` is what `headers()` gives: one object per request, both times the page is drawn. */
function silentFor(request: object): Set<string> {
  const silent = silentIn.get(request) ?? new Set<string>();
  silentIn.set(request, silent);
  return silent;
}

/** Seconds the category tree (reference data) is kept by Next's fetch cache. */
const CATEGORIES_REVALIDATE = 300;

/**
 * Seconds a page of the catalog, an item and a public profile are kept by Next's fetch cache (owner,
 * 2026-11-28: the site must carry 1000+ active people): a popular page is asked from the API about every
 * 20 seconds, not on every visit. A booking still checks the days on the API, so a calendar a few seconds
 * old can never double-book. `CATALOG_CACHE_SECONDS=0` keeps everything fresh (the e2e run).
 */
const PUBLIC_REVALIDATE = (() => {
  const seconds = Number(process.env.CATALOG_CACHE_SECONDS ?? 20);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
})();

/**
 * The typed client for Server Components: straight to the API (no proxy, no cookies: only public
 * data), never cached unless said, and given up after 6 s so an API that is away shows the error page.
 * Next keeps only 200 answers, so a failure is never cached. `fetch` gets the address and the signal itself
 * (see inTime), so this client only reads: a method or a body would be lost. The answer's body is read within
 * the same limit.
 */
function client(revalidate?: number) {
  return createApiClient(resolveApiUrl(process.env.NEXT_PUBLIC_API_URL, process.env.NODE_ENV), {
    fetch: async ({ url, headers: sent }: Request) => {
      const silent = silentFor(await headers());
      if (silent.has(url)) throw new Error('No answer a moment ago');
      try {
        return await inTime(TIMEOUT_MS, async (signal) => {
          const response = await fetch(url, {
            headers: sent,
            signal,
            ...(revalidate === undefined ? { cache: 'no-store' } : { next: { revalidate } }),
          });
          return new Response(await response.arrayBuffer(), response);
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'TimeoutError') silent.add(url);
        throw error;
      }
    },
  });
}

async function load<T>(call: () => Promise<{ data?: T; response: Response }>): Promise<Loaded<T>> {
  // Not in the try: while building, this is how Next learns that the page waits for a visitor's request.
  await headers();
  try {
    const { data, response } = await call();
    return response.ok && data !== undefined ? { ok: true, data } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** One request per server render, shared by the layout (menu) and the page. */
export const loadCategories = cache(async (): Promise<Loaded<CategoryNode[]>> => {
  const loaded = await load(() => client(CATEGORIES_REVALIDATE).GET('/api/v1/categories'));
  if (!loaded.ok) return loaded;
  // An API one release behind (Render deploys after Vercel) counts as no answer: no menu, no crash.
  return isCurrentTree(loaded.data.categories)
    ? { ok: true, data: loaded.data.categories }
    : { ok: false, status: 502 };
});

/**
 * Visible items per category and the newest covers of each top category (the catalog index, the home's
 * shelf); a minute old at most. An API without it: no counts, no covers.
 */
export const loadCategoryOverview = cache(async (): Promise<CategoryCounts | undefined> => {
  const loaded = await load(() => client(60).GET('/api/v1/catalog/category-counts'));
  return loaded.ok ? loaded.data : undefined;
});

export const loadItem = cache(async (id: string): Promise<Loaded<ItemDetail>> => {
  const loaded = await load(() =>
    client(PUBLIC_REVALIDATE).GET('/api/v1/catalog/listings/{id}', { params: { path: { id } } }),
  );
  return loaded.ok ? { ok: true, data: loaded.data.item } : loaded;
});

// React's cache compares arguments by identity, so the queries go in as their JSON.
const searchByKey = cache(async (key: string): Promise<Loaded<CatalogPage>> =>
  load(() =>
    client(PUBLIC_REVALIDATE).GET('/api/v1/catalog/listings', {
      params: { query: toApiSearch(JSON.parse(key) as CatalogQuery) as never },
    }),
  ),
);

/** The query in the visitor's country, unless it names one (owner, 2026-11-16: one country at a time). */
const inCountry = async (query: CatalogQuery): Promise<CatalogQuery> =>
  query.country ? query : { ...query, country: await currentCountry() };

/** One page of the catalog, in the visitor's country; the same query twice in one render is asked once. */
export const loadSearch = async (query: CatalogQuery) => searchByKey(JSON.stringify(await inCountry(query)));

/**
 * The facts at the foot of a category page: the category's items in the visitor's country (and the
 * city, when the page names one), whatever the other filters, read cheapest first from the catalog's own
 * list, at most FACTS_MAX_PAGES pages. Undefined when the API does not answer; null when the category is empty.
 */
export const loadCategoryFacts = cache(
  async (category: string, city: string | undefined): Promise<CategoryFacts | null | undefined> => {
    const query = (page: number): CatalogQuery => ({
      page,
      category,
      ...(city ? { city } : {}),
      sort: 'price_asc',
    });
    const first = await loadSearch(query(1));
    if (!first.ok) return undefined;
    const pages = factsPages(first.data.total, first.data.pageSize || CATALOG_PAGE_SIZE);
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, pages - 1) }, (_, index) => loadSearch(query(index + 2))),
    );
    // A page that did not come counts as not read: the rows that need every item are then left out.
    const items = [first, ...rest].flatMap((page) => (page.ok ? page.data.items : []));
    return categoryFacts(items, first.data.total, city);
  },
);

const placesIn = cache(async (country: string): Promise<Loaded<PlacesResponse>> =>
  load(() => client(300).GET('/api/v1/catalog/places', { params: { query: { country } as never } })),
);

/** The countries with items, and the cities and districts of the visitor's country (kept 5 minutes). */
export const loadPlaces = async (): Promise<Loaded<PlacesResponse>> => placesIn(await currentCountry());

export const loadProfile = cache(async (id: string): Promise<Loaded<PublicProfile>> =>
  load(() => client(PUBLIC_REVALIDATE).GET('/api/v1/users/{id}', { params: { path: { id } } })),
);

/** The newest public reviews about a person, with their average and how many gave each number of stars. */
export const loadUserReviews = cache(async (id: string): Promise<Loaded<ReviewPage>> =>
  load(() =>
    client(PUBLIC_REVALIDATE).GET('/api/v1/users/{id}/reviews', {
      params: { path: { id }, query: { page: 1 } },
    }),
  ),
);

/** The renters' newest public reviews of one item (the item page's own endpoint; the home's "What people say"). */
export const loadListingReviews = cache(async (id: string): Promise<Loaded<ReviewPage>> =>
  load(() =>
    client(PUBLIC_REVALIDATE).GET('/api/v1/catalog/listings/{id}/reviews', {
      params: { path: { id }, query: { page: 1 } },
    }),
  ),
);

/** People whose name or @username matches the words (the search page shows them above the items); a minute old. */
export const loadPeople = cache(async (q: string): Promise<Loaded<PeopleResponse>> =>
  load(() => client(60).GET('/api/v1/people', { params: { query: { q } } })),
);

export const loadSitemap = cache(async (): Promise<Loaded<SitemapResponse>> =>
  load(() => client().GET('/api/v1/catalog/sitemap')),
);
