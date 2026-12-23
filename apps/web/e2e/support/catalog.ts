import { expect, type APIRequestContext, type Browser } from '@playwright/test';
import { WEB_URL } from '../../playwright.config';
import { asOwnVisitor, registerByApi } from './accounts';
import { attributesFor, createListingByApi, uploadPhotoByApi, type Category } from './listings';

type Tree = { categories: (Category & { slugs: Record<string, string> })[] };

/** A category by its slug anywhere in the tree. */
export async function categoryBySlug(request: APIRequestContext, slug: string) {
  const { categories } = (await (await request.get('/api/v1/categories')).json()) as Tree;
  const all = categories.flatMap((root) => [root, ...(root.children as Tree['categories'])]);
  const found = all.find((category) => category.slug === slug);
  if (!found) throw new Error(`no category ${slug}`);
  return found;
}

/** A person may list 30 things an hour (429 after that); one worker runs all the specs within that hour. */
const LISTINGS_PER_OWNER = 25;

/**
 * Access lasts 15 minutes and request contexts do not renew it. Renewed at the first listing after 5, so
 * whoever publishes one has at least 10 minutes to go on with it.
 */
const RENEW_AFTER_MS = 5 * 60_000;

let lender: Promise<{ request: APIRequestContext; id: string; email: string }> | null = null;
let listed = 0;
let renewedAt = 0;

/**
 * One owner for many listings, «Jānis Ozols», writing in Latvian: sign-ups are capped an hour. The next
 * one takes over before the cap on listings.
 */
function sharedOwner(browser: Browser) {
  if (listed === LISTINGS_PER_OWNER) {
    lender = null;
    listed = 0;
  }
  listed += 1;
  if (lender && Date.now() - renewedAt > RENEW_AFTER_MS) {
    renewedAt = Date.now();
    lender = lender.then(async (owner) => {
      const res = await owner.request.post('/api/v1/auth/refresh');
      expect(res.status(), await res.text()).toBe(200);
      return owner;
    });
  }
  if (!lender) renewedAt = Date.now();
  lender ??= (async () => {
    const context = await browser.newContext({ baseURL: WEB_URL });
    await asOwnVisitor(context);
    // Shown as @janis.… everywhere (owner, 2026-11-16: usernames, not full names).
    const { email } = await registerByApi(context.request, {
      name: 'Jānis Ozols',
      locale: 'lv',
      username: `janis.${Math.random().toString(36).slice(2, 8)}`,
    });
    const { user } = (await (await context.request.get('/api/v1/me')).json()) as { user: { id: string } };
    return { request: context.request, id: user.id, email };
  })();
  return lender;
}

/** A word nobody else's listing has, so a search finds only this test's items. */
export const uniqueWord = (tag: string) =>
  `${tag}${Date.now().toString(36)}${Math.round(Math.random() * 1e6).toString(36)}`;

export type Published = {
  id: string;
  title: string;
  slug: string;
  ownerId: string;
  ownerRequest: APIRequestContext;
  ownerEmail?: string;
};

/**
 * Publishes a listing the whole way (owner drafts, uploads a photo, publishes: it goes live at once,
 * with no review since 2026-12-18). Returns the owner's request for later changes.
 */
export async function publishListing(
  browser: Browser,
  {
    title,
    categorySlug = 'drills-drivers',
    fields = {},
    owner,
  }: {
    title: string;
    categorySlug?: string;
    fields?: Record<string, unknown>;
    owner?: { request: APIRequestContext; id: string };
  },
): Promise<Published> {
  const {
    request: ownerRequest,
    id: ownerId,
    email: ownerEmail,
  } = owner ? { ...owner, email: undefined } : await sharedOwner(browser);
  const category = await categoryBySlug(ownerRequest, categorySlug);
  const listing = await createListingByApi(ownerRequest, {
    categoryId: category.id,
    title,
    description: 'Strong and light, with two batteries and a case. Charged before every rental.',
    condition: 'GOOD',
    attributes: attributesFor(category),
    dailyCents: 1500,
    weeklyDiscountPercent: 10,
    depositCents: 5000,
    minDays: 1,
    maxDays: 30,
    city: 'Rīga',
    district: 'Centrs',
    lat: 56.9496,
    lng: 24.1052,
    ...fields,
  });
  await uploadPhotoByApi(ownerRequest, listing.id);
  const submitted = await ownerRequest.post(`/api/v1/listings/${listing.id}/submit`);
  expect(submitted.status(), await submitted.text()).toBe(200);

  const address = (await (
    await ownerRequest.get(`/api/v1/catalog/listings/${listing.id}/address`)
  ).json()) as { slug: string };
  return {
    id: listing.id,
    title,
    slug: address.slug,
    ownerId,
    ownerRequest,
    ...(ownerEmail && { ownerEmail }),
  };
}
