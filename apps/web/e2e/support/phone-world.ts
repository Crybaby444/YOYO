import { expect, type APIRequestContext, type Browser, type Locator, type Page } from '@playwright/test';
import dealsEn from '../../messages/deals/en.json' with { type: 'json' };
import dealsLv from '../../messages/deals/lv.json' with { type: 'json' };
import dealsRu from '../../messages/deals/ru.json' with { type: 'json' };
import { asOwnVisitor, PASSWORD, registerByApi, uniqueEmail } from './accounts';
import { publishListing, type Published } from './catalog';
import { returnedDealByApi, rigaDay, stepByApi, topUpByApi } from './deals';
import { fixture, readyListingByApi, signInAsAdmin, uploadPhotoByApi } from './listings';
import type { LANGUAGES } from './phone';
import { readFile } from 'node:fs/promises';

/** Titles as people really write them, with the long words of each language. */
const TITLES = [
  'Аккумуляторный перфоратор с пылеулавливателем и чемоданом принадлежностей',
  'Profesionāls betona perforators ar putekļu nosūcēju un piederumu koferi',
  'Heavy-duty construction scaffolding with stabilisers and wheels',
  'Электрическая газонокосилка-робот для больших участков',
  'Daudzfunkcionāls elektroinstrumentu komplekts remontdarbiem',
  'Drill',
];

export type PhoneWorld = {
  renter: { email: string; id: string };
  owner: { email: string; id: string };
  listingId: string;
  slug: string;
  draftId: string;
  conversationId: string;
  deals: Record<
    | 'requested'
    | 'accepted'
    | 'signed'
    | 'paid'
    | 'active'
    | 'returned'
    | 'disputed'
    | 'finished'
    | 'completed'
    | 'cancelled',
    string
  >;
};

async function member(browser: Browser, baseURL: string | undefined, name: string) {
  const context = await browser.newContext({ baseURL });
  await asOwnVisitor(context);
  const email = uniqueEmail('phone');
  // Shown as @name everywhere: a real one, as long as they get.
  const username = `${name
    .split(' ')[0]!
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toLowerCase()}.${Math.random().toString(36).slice(2, 9)}`;
  await registerByApi(context.request, { email, name, username });
  const { user } = (await (await context.request.get('/api/v1/me')).json()) as { user: { id: string } };
  return { request: context.request, email, id: user.id };
}

const ok = async (res: Awaited<ReturnType<APIRequestContext['post']>>) => {
  expect(res.ok(), `${res.url()} ${res.status()} ${await res.text()}`).toBe(true);
  return res;
};

/** The owner's papers are checked, as most owners' will be: the "ID checked" tag stands on every card. */
async function passIdentityCheck(browser: Browser, baseURL: string | undefined, who: APIRequestContext) {
  const picture = { name: 'item.jpg', mimeType: 'image/jpeg', buffer: await readFile(fixture('item.jpg')) };
  await ok(
    await who.post('/api/v1/me/identity', {
      multipart: { document: picture, selfie: picture, documentType: 'ID_CARD', consent: 'true' },
    }),
  );
  const { user } = (await (await who.get('/api/v1/me')).json()) as { user: { id: string } };
  const context = await browser.newContext({ baseURL });
  await asOwnVisitor(context);
  const moderator = await context.newPage();
  await signInAsAdmin(moderator);
  const queue = (await (await moderator.request.get('/api/v1/admin/identity')).json()) as {
    items: { id: string; user: { id: string } }[];
  };
  const mine = queue.items.find((item) => item.user.id === user.id)!;
  await ok(
    await moderator.request.post(`/api/v1/admin/identity/${mine.id}`, { data: { decision: 'approve' } }),
  );
  await context.close();
}

/**
 * Two people with a full life on Yoyo: an owner with things under long names, and a renter with a deal in every
 * state, a conversation, saved things, notifications and a wallet with a history. The account pages are measured
 * on this, not on empty states.
 */
export async function phoneWorld(browser: Browser, baseURL: string | undefined): Promise<PhoneWorld> {
  const owner = await member(browser, baseURL, 'Konstantīns Aleksandrovičs-Bērziņš');
  const renter = await member(browser, baseURL, 'Anna Bērziņa');
  const listings: Published[] = [];
  for (const title of TITLES) listings.push(await publishListing(browser, { title, owner }));
  await passIdentityCheck(browser, baseURL, owner.request);
  // Three photos and a weekly discount: the card's cover then carries everything it can.
  for (let i = 0; i < 2; i++) await uploadPhotoByApi(owner.request, listings[0]!.id);
  // A small category with things in two districts: its foot lists the districts and the other categories.
  for (const district of ['Centrs', 'Teika'])
    await publishListing(browser, {
      title: 'Tālskatis ar statīvu putnu vērošanai',
      categorySlug: 'binoculars',
      fields: { district },
      owner,
    });
  const draft = await readyListingByApi(owner.request, TITLES[1]!);

  for (let i = 0; i < 6; i++) await topUpByApi(renter.request, 20_000);
  const at = (i: number) => listings[i % listings.length]!.id;
  const book = async (listingId: string, from: number, to: number) => {
    const res = await ok(
      await renter.request.post('/api/v1/bookings', {
        data: {
          listingId,
          start: rigaDay(from),
          end: rigaDay(to),
          message: 'Labdien! Vai var paņemt jau no rīta, pirms darba? Atvedīšu atpakaļ vakarā.',
        },
      }),
    );
    return ((await res.json()) as { booking: { id: string } }).booking.id;
  };
  const [r, o] = [renter.request, owner.request];
  const sign = async (listingId: string, from: number, to: number) => {
    const id = await book(listingId, from, to);
    await stepByApi(o, id, { type: 'ACCEPT' });
    await stepByApi(r, id, { type: 'SIGN' });
    await stepByApi(o, id, { type: 'SIGN' });
    return id;
  };
  const paid = async (listingId: string, from: number, to: number) => {
    const id = await sign(listingId, from, to);
    await stepByApi(r, id, { type: 'PAY', method: 'WALLET' });
    return id;
  };

  const paidDeal = await paid(at(2), 0, 2);
  const active = await paid(at(3), 0, 3);
  await stepByApi(o, active, { type: 'MARK_HANDED_OVER' });
  await stepByApi(r, active, { type: 'CONFIRM_RECEIVED' });
  const returned = await returnedDealByApi(r, o, at(0));
  const disputed = await returnedDealByApi(r, o, at(1));
  const photo = await ok(
    await o.post(`/api/v1/bookings/${disputed}/photos?kind=DAMAGE`, {
      multipart: {
        file: { name: 'item.jpg', mimeType: 'image/jpeg', buffer: await readFile(fixture('item.jpg')) },
      },
    }),
  );
  const { photo: shot } = (await photo.json()) as { photo: { id: string } };
  await stepByApi(o, disputed, {
    type: 'REPORT_DAMAGE',
    description: 'Корпус треснул возле рукоятки, пылеулавливатель не закрывается.',
    photoIds: [shot.id],
  });
  await stepByApi(r, disputed, {
    type: 'REJECT_DAMAGE',
    note: 'Plaisa bija jau saņemšanas brīdī, tā redzama nodošanas fotogrāfijā.',
  });
  const completed = await returnedDealByApi(r, o, at(4));
  await stepByApi(o, completed, { type: 'ALL_FINE' });
  for (const who of [r, o])
    await ok(
      await who.post(`/api/v1/bookings/${completed}/reviews`, {
        data: {
          rating: 4,
          ...(who === r && { itemRating: 5 }),
          text: 'Viss kārtībā, saziņa ātra un inventārs labā stāvoklī.',
        },
      }),
    );
  // Over, with nobody's review yet: the form is on the page.
  const finished = await returnedDealByApi(r, o, at(5));
  await stepByApi(o, finished, { type: 'ALL_FINE' });
  const cancelled = await paid(at(4), 12, 14);
  await stepByApi(r, cancelled, { type: 'CANCEL', reason: 'Планы изменились, ремонт перенесли на весну.' });

  // Last: an open request blocks another one for the same thing.
  const signed = await sign(at(0), 12, 14);
  const requested = await book(at(5), 5, 9);
  const accepted = await book(at(1), 5, 9);
  await stepByApi(o, accepted, { type: 'ACCEPT' });

  for (const listing of listings) await ok(await r.put(`/api/v1/me/favorites/${listing.id}`));
  await ok(await r.post(`/api/v1/users/${owner.id}/follow`));
  const opened = await ok(await r.post(`/api/v1/users/${owner.id}/conversation`));
  const { conversation } = (await opened.json()) as { conversation: { id: string } };
  for (const [who, text] of [
    [r, 'Labdien! Vai perforators der arī dzelzsbetonam?'],
    [o, 'Jā, der. Komplektā ir arī putekļu nosūcējs un trīs urbji.'],
    [
      r,
      'Спасибо! А водопроизводительность пылеулавливателя какая? https://example.com/very/long/address/without/spaces',
    ],
    [o, 'Atbildēšu vakarā, kad būšu mājās.'],
  ] as const)
    await ok(await who.post(`/api/v1/conversations/${conversation.id}/messages`, { data: { text } }));

  return {
    renter: { email: renter.email, id: renter.id },
    owner: { email: owner.email, id: owner.id },
    listingId: listings[0]!.id,
    slug: listings[0]!.slug,
    draftId: draft.id,
    conversationId: conversation.id,
    deals: {
      requested,
      accepted,
      signed,
      paid: paidDeal,
      active,
      returned,
      disputed,
      finished,
      completed,
      cancelled,
    },
  };
}

/** A conversation longer than any phone's screen, between the person of `mine` and somebody new. */
export async function longConversation(
  browser: Browser,
  baseURL: string | undefined,
  mine: APIRequestContext,
): Promise<string> {
  const other = await member(browser, baseURL, 'Jānis Kalniņš');
  const opened = await ok(await mine.post(`/api/v1/users/${other.id}/conversation`));
  const { conversation } = (await opened.json()) as { conversation: { id: string } };
  for (let i = 0; i < 12; i++)
    for (const [who, text] of [
      [mine, 'Labdien! Vai perforators der arī dzelzsbetonam?'],
      [other.request, 'Jā, der. Komplektā ir arī putekļu nosūcējs un trīs urbji.'],
    ] as const)
      await ok(await who.post(`/api/v1/conversations/${conversation.id}/messages`, { data: { text } }));
  return conversation.id;
}

/** Signs this browser in as one of the two people. */
export async function signInAs(page: Page, email: string) {
  await ok(await page.request.post('/api/v1/auth/login', { data: { email, password: PASSWORD } }));
}

/** The content itself is on the page, not the grey shapes that stand there while the data is on its way. */
export async function contentShown(page: Page) {
  await page.waitForLoadState('networkidle');
  const waiting = page
    .locator('main :is([aria-busy="true"], [data-skeleton-row], [aria-hidden="true"] .animate-pulse)')
    .filter({ visible: true });
  await expect(waiting).toHaveCount(0, { timeout: 30_000 });
}

/** Every working page, with what shows that its content has come. */
export function phonePages(w: PhoneWorld) {
  const deal = '[data-deal]';
  return {
    visitor: [
      ['catalog', '/c', 'main ul'],
      ['category', '/c/tools', 'article'],
      ['subcategory', '/c/drills-drivers', 'article'],
      ['small category', '/c/binoculars', '#catalog-facts-districts'],
      ['search', '/search', 'article'],
      ['search empty', '/search?q=zzqqxx&price_max=5', '[data-fresh-instead]'],
      ['listing', `/listings/${w.listingId}-${w.slug}`, '[data-range-status]'],
    ],
    renter: [
      [
        'listing, days picked',
        `/listings/${w.listingId}-${w.slug}?from=${rigaDay(20)}&to=${rigaDay(24)}`,
        '[data-total]',
      ],
      ['messages', '/messages', '[data-conversation], main li'],
      ['conversation', `/messages/${w.conversationId}`, 'main textarea'],
      ['notifications', '/notifications', 'main li'],
      ['my deals', '/bookings', '[data-deal-card]'],
      ...Object.entries(w.deals).map(([state, id]) => [`deal ${state}`, `/bookings/${id}`, deal]),
      ['wallet', '/wallet', '[data-ledger]'],
      ['saved', '/saved', 'article'],
      ['settings', '/settings', 'main h1'],
      ['settings profile', '/settings/profile', 'main form'],
      ['settings account', '/settings/account', 'main h1'],
      ['settings security', '/settings/security', 'main h1'],
      ['settings notifications', '/settings/notifications', 'main h1'],
      ['identity', '/verify-identity', 'main [data-identity-check]'],
    ],
    owner: [
      ['deal requested, owner', `/bookings/${w.deals.requested}`, deal],
      ['deal returned, owner', `/bookings/${w.deals.returned}`, deal],
      ['my deals, owner', '/bookings?role=owner', '[data-deal-card]'],
      ['my items', '/dashboard/lending', 'article, main li'],
      ['builder new', '/listings/new', 'main h2'],
      ...['photos', 'basics', 'attributes', 'price', 'place', 'rules'].map((step) => [
        `builder ${step}`,
        `/listings/${w.draftId}/edit?step=${step}`,
        'main h2',
      ]),
      ['edit listing', `/listings/${w.listingId}/edit`, 'main h2'],
    ],
  } as Record<'visitor' | 'renter' | 'owner', [screen: string, path: string, ready: string][]>;
}

const DEALS = { en: dealsEn, lv: dealsLv, ru: dealsRu };
/** An open menu, dialog or filter's sheet. */
export const LAYER = 'dialog[open], [data-filter-bar] [role="dialog"], main [role="menu"]';

type Opens = [
  name: string,
  path: string,
  opener: (page: Page) => Locator,
  then?: (page: Page) => Promise<void>,
];

/** What opens over the pages: the filters' sheets, the map, the photos, the menus and every dialog. */
export function phoneLayers(
  w: PhoneWorld,
  { locale, m }: (typeof LANGUAGES)[number],
): Record<'visitor' | 'renter' | 'owner', Opens[]> {
  const d = DEALS[locale];
  const listing = `/listings/${w.listingId}`;
  const draft = `/listings/${w.draftId}/edit?step=photos`;
  const filter = (at: number) => (page: Page) =>
    page.locator('[data-filter-bar] button[aria-haspopup="dialog"]').nth(at);
  const menu = (at: number) => (page: Page) => page.locator('main [aria-haspopup="menu"]').nth(at);
  const step = (kind: string) => (page: Page) => page.locator(`[data-action="${kind}"]`);
  const named = (name: string) => (page: Page) =>
    page.locator('main').getByRole('button', { name, exact: true }).first();
  return {
    visitor: [
      ['dates', '/search', filter(0)],
      ['price', '/search', filter(1)],
      ['category', '/search', filter(2)],
      ['district', '/search', filter(3)],
      ['sort', '/search', filter(4)],
      [
        'map',
        '/search',
        (page) => page.locator('[data-map-open]'),
        (page) => expect(page.locator('dialog[open] .leaflet-container')).toBeVisible(),
      ],
      ['photos', listing, (page) => page.locator('main li button:has(img)').first()],
    ],
    renter: [
      ['report the listing', listing, named(d.report.listing)],
      ['withdraw the request', `/bookings/${w.deals.requested}`, step('WITHDRAW')],
      ['sign', `/bookings/${w.deals.accepted}`, step('SIGN')],
      ['cancel', `/bookings/${w.deals.accepted}`, step('CANCEL')],
      [
        'pay by card',
        `/bookings/${w.deals.signed}`,
        step('PAY'),
        (page) => page.locator('dialog[open] input[value="CARD"]').check(),
      ],
      ['not received', `/bookings/${w.deals.paid}`, step('REPORT_NOT_RECEIVED')],
      ['top up', '/wallet', named(d.wallet.topUp)],
      ['withdraw money', '/wallet', named(d.wallet.withdraw)],
      ['change email', '/settings/account', named(m.settings.account.email.changeLabel)],
      ['delete the account', '/settings/account', named(m.settings.security.delete.open)],
      ['sign out everywhere', '/settings/security', named(m.settings.security.logoutAll.open)],
    ],
    owner: [
      ['decline', `/bookings/${w.deals.requested}`, step('DECLINE')],
      ['report damage', `/bookings/${w.deals.returned}`, step('REPORT_DAMAGE')],
      ['all fine', `/bookings/${w.deals.returned}`, step('ALL_FINE')],
      ['menu of an item on the right', '/dashboard/lending', menu(0)],
      ['menu of an item on the left', '/dashboard/lending', menu(1)],
      ['delete the draft', draft, named(m.listingActions.delete)],
      ['menu of a photo', draft, menu(0)],
      ['preview', draft, named(m.builder.preview.open)],
    ],
  };
}
