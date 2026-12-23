import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetAccounts, resetDeals } from './support/db';
import { day, requestBooking, returnedDeal, step } from './support/deals';
import { resetListings, seedListing, signedInClient, type Client } from './support/listings';
import { createTestApp, type TestApp } from './support/test-app';

/**
 * People are known to others by `@username` and first name only (owner, 2026-12-11). Every GET route a
 * guest or an ordinary user can call is read here by a guest, both sides of a deal and a stranger, and no
 * answer may carry another person's surname, email or phone. The routes come from openapi.json, so a new
 * one is swept too (or fails here until it gets its ids below).
 */
type Doc = { paths: Record<string, Record<string, unknown>> };
type Json = Record<string, unknown>;

/** Not swept: files and redirects, and the address search, which asks an outside service. */
const SKIPPED = new Set([
  '/api/v1/auth/google',
  '/api/v1/auth/google/callback',
  '/api/v1/auth/apple',
  '/api/v1/bookings/{id}/contract.pdf', // names both sides on purpose (contract.e2e)
  '/api/v1/media/{key}/{variant}',
  '/api/v1/geo/search',
  '/api/v1/geo/reverse',
]);

const marker = (who: string, n: number) => ({
  surname: `Zzsurname${who}`,
  email: `zzmail${who}@mail.lv`,
  phone: `+3712900000${n}`,
});
const MARKERS = { owner: marker('owner', 1), renter: marker('renter', 2), stranger: marker('stranger', 3) };
type Who = keyof typeof MARKERS;
const PEOPLE = Object.keys(MARKERS) as Who[];

/**
 * The full names a deal shows its two sides on purpose: the signatures, and the other side in the export
 * once both sides signed the contract (`signed`). Before that the export names them publicly (owner, 2026-12-17).
 */
function withoutDealNames(path: string, body: Json, signed: Set<string>): Json {
  const copy = structuredClone(body);
  if (path === '/api/v1/me/export')
    for (const deal of copy['deals'] as Json[])
      if (signed.has(deal['id'] as string)) delete deal['otherSide'];
  if (path === '/api/v1/bookings/{id}') delete (copy['booking'] as Json)['signatures'];
  if (path === '/api/v1/me/bookings') for (const deal of copy['items'] as Json[]) delete deal['signatures'];
  return copy;
}

/** Whose surname, email or phone `body` carries, apart from the viewer's own. */
function leaksIn(viewer: Who | 'guest', body: unknown): string[] {
  const text = JSON.stringify(body).toLowerCase();
  return PEOPLE.filter((who) => who !== viewer).flatMap((who) =>
    Object.entries(MARKERS[who])
      .filter(([, value]) => text.includes(value.toLowerCase()))
      .map(([what]) => `${who}'s ${what}`),
  );
}

describe('no answer names another person by surname, email or phone', () => {
  let t: TestApp;
  let clients: Record<Who, Client>;
  /** The addresses to read for each route with ids or required filters. */
  let urls: Record<string, string[]>;
  /** Deals whose contract both sides signed. */
  const signed = new Set<string>();

  beforeAll(async () => {
    t = await createTestApp();
    await resetDeals(t.prisma);
    await resetListings(t);
    await resetAccounts(t.prisma);
    const person = async (who: Who, first: string) => {
      const { surname, email, phone } = MARKERS[who];
      const client = await signedInClient(t, { name: `${first} ${surname}`, email, username: `test.${who}` });
      await t.prisma.user.update({
        where: { id: client.user.id },
        data: { phone, phoneVerifiedAt: t.clock.now() },
      });
      return client;
    };
    const owner = await person('owner', 'Olga');
    const renter = await person('renter', 'Rita');
    const stranger = await person('stranger', 'Sam');
    clients = { owner, renter, stranger };

    for (const [a, b] of [
      [renter, owner],
      [stranger, owner],
      [owner, renter],
    ] as const)
      await a.post(`/users/${b.user.id}/follow`).expect(204);

    // A finished deal with both reviews, one the renter alone has signed, and one only requested.
    const done = await returnedDeal(t, owner, renter);
    signed.add(done);
    await step(owner, done, { type: 'ALL_FINE' });
    const review = { rating: 5, text: 'Easy hand-over, all as shown.' };
    await owner.post(`/bookings/${done}/reviews`).send(review).expect(201);
    await renter
      .post(`/bookings/${done}/reviews`)
      .send({ ...review, itemRating: 5 })
      .expect(201);
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED', title: 'Second drill' });
    const open = await requestBooking(t, renter, listing.id, 5, 6, { message: 'After 18:00, please.' });
    await step(owner, open.id, { type: 'ACCEPT' });
    await step(renter, open.id, { type: 'SIGN' });
    const other = await seedListing(t, owner.user, { status: 'PUBLISHED', title: 'Third drill' });
    const requested = await requestBooking(t, stranger, other.id, 5, 6);
    const reviewed = (await t.prisma.booking.findUniqueOrThrow({ where: { id: done } })).listingId;

    const dates = { start: day(t, 9), end: day(t, 10) };
    await renter
      .post(`/listings/${listing.id}/offers`)
      .send({ ...dates, dailyCents: 1200 })
      .expect(201);
    await stranger.put(`/me/favorites/${listing.id}`).expect(204);
    const shop = (
      await owner
        .post('/me/shops')
        .send({ name: 'Tools', listingIds: [listing.id] })
        .expect(201)
    ).body as { id: string };

    // A stranger may write to anyone: about an item and directly, with no deal between them.
    const about = (await stranger.post(`/listings/${listing.id}/conversation`).expect(200)).body.conversation;
    const direct = (await stranger.post(`/users/${owner.user.id}/conversation`).expect(200)).body
      .conversation;
    for (const c of [about, direct] as { id: string }[])
      for (const side of [stranger, owner])
        await side.post(`/conversations/${c.id}/messages`).send({ text: 'Hello!' }).expect(201);

    const people = PEOPLE.map((who) => clients[who].user.id);
    const listings = [listing.id, reviewed];
    const each = (ids: string[], path: string) => ids.map((id) => path.replace('{id}', id));
    const same = (path: string, ids: string[]) => [path, each(ids, path)] as const;
    const roles = (path: string) => [path, [`${path}?role=owner`, `${path}?role=renter`]] as const;
    const on = `start=${dates.start}&end=${dates.end}`;
    urls = Object.fromEntries([
      same('/api/v1/users/{id}', people),
      same('/api/v1/users/{id}/reviews', people),
      same('/api/v1/users/{id}/followers', people),
      same('/api/v1/users/{id}/following', people),
      same('/api/v1/users/{id}/shops', people),
      same('/api/v1/shops/{id}', [shop.id]),
      same('/api/v1/catalog/listings/{id}', listings),
      same('/api/v1/catalog/listings/{id}/address', listings),
      same('/api/v1/catalog/listings/{id}/reviews', listings),
      same('/api/v1/listings/{id}', listings),
      same('/api/v1/listings/{id}/booking-terms', listings),
      ['/api/v1/listings/{id}/quote', [`/api/v1/listings/${listing.id}/quote?${on}`]],
      same('/api/v1/bookings/{id}', [done, open.id, requested.id]),
      same('/api/v1/bookings/{id}/reviews', [done]),
      same('/api/v1/bookings/{id}/photos', [done]),
      same('/api/v1/bookings/{id}/history', [done, open.id]),
      same('/api/v1/bookings/{id}/conversation', [done, open.id]),
      same('/api/v1/bookings/{id}/signing', [open.id]),
      same('/api/v1/conversations/{id}', [about.id, direct.id]),
      roles('/api/v1/me/bookings'),
      roles('/api/v1/me/offers'),
      ['/api/v1/people', ['/api/v1/people?q=test']],
      ['/api/v1/catalog/suggest', ['/api/v1/catalog/suggest?q=drill']],
      ['/api/v1/catalog/items', [`/api/v1/catalog/items?ids=${listings.join(',')}`]],
      ['/api/v1/catalog/cities', ['/api/v1/catalog/cities?country=LV&q=r']],
      ['/api/v1/auth/username-available', ['/api/v1/auth/username-available?username=test.owner']],
    ]) as Record<string, string[]>;
  });

  afterAll(async () => {
    await t.close();
  });

  const read = (viewer: Who | 'guest', url: string) =>
    viewer === 'guest' ? request(t.server).get(url) : clients[viewer].get(url.replace('/api/v1', ''));

  async function sweep(): Promise<{ leaks: string[]; silent: string[] }> {
    const doc = JSON.parse(readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')) as Doc;
    const paths = Object.keys(doc.paths).filter(
      (p) => 'get' in doc.paths[p]! && !p.startsWith('/api/v1/admin') && !SKIPPED.has(p),
    );
    const leaks: string[] = [];
    const silent: string[] = [];
    for (const path of paths) {
      if (path.includes('{') && !urls[path]) throw new Error(`${path}: give the sweep its ids`);
      let answered = false;
      for (const url of urls[path] ?? [path]) {
        for (const viewer of ['guest', ...PEOPLE] as const) {
          const res = await read(viewer, url);
          if (res.status >= 500) throw new Error(`${url} as ${viewer}: ${res.status}`);
          const ok = res.status === 200;
          answered ||= ok;
          for (const leak of leaksIn(
            viewer,
            ok ? withoutDealNames(path, res.body as Json, signed) : res.body,
          ))
            leaks.push(`GET ${path} as ${viewer}: ${leak}`);
        }
      }
      if (!answered) silent.push(path);
    }
    return { leaks: [...new Set(leaks)], silent };
  }

  it('with usernames, as a guest, as each side of a deal and as a stranger', async () => {
    expect(await sweep()).toEqual({ leaks: [], silent: [] });
  }, 120_000);

  it('the export names the other side in full only once both signed the contract', async () => {
    const deals = async (who: Who) =>
      Object.fromEntries(
        ((await clients[who].get('/me/export').expect(200)).body.deals as Json[]).map((d) => [
          d['id'],
          d['otherSide'],
        ]),
      );
    const [owner, renter, stranger] = await Promise.all(PEOPLE.map(deals));
    expect(Object.values(owner!)).toHaveLength(3);
    expect(Object.values(renter!)).toHaveLength(2);
    expect(Object.values(stranger!)).toEqual(['@test.owner']);
    expect(Object.values(owner!).sort()).toEqual([
      '@test.renter',
      '@test.stranger',
      `Rita ${MARKERS.renter.surname}`,
    ]);
    expect(Object.values(renter!).sort()).toEqual(['@test.owner', `Olga ${MARKERS.owner.surname}`]);
  });

  it('a deal still shows its two sides the signed full names', async () => {
    const items = (await clients.owner.get('/me/bookings?role=owner').expect(200)).body.items as {
      signatures: { fullName: string }[];
    }[];
    const signed = items.flatMap((b) => b.signatures.map((s) => s.fullName));
    expect(signed).toContain(`Rita ${MARKERS.renter.surname}`);
  });

  it('emails do not name the other person by surname, email or phone either', async () => {
    await t.mailSent();
    expect(t.mail.sent.length).toBeGreaterThan(0);
    const leaks = t.mail.sent.flatMap((m) => {
      const to = PEOPLE.find((who) => MARKERS[who].email === m.to);
      return leaksIn(to ?? 'guest', [m.subject, m.text, m.html]).map((l) => `${m.subject} to ${m.to}: ${l}`);
    });
    expect(leaks).toEqual([]);
  });

  it('people who have not chosen a username show by the first name alone', async () => {
    await t.prisma.user.updateMany({ data: { username: null } });
    const { leaks } = await sweep();
    expect(leaks).toEqual([]);
    const feed = (await clients.stranger.get('/me/following/feed').expect(200)).body;
    expect(feed.items[0].owner).toMatchObject({ name: 'Olga', firstName: 'Olga', username: null });
    const id = feed.items[0].id as string;
    const terms = (await request(t.server).get(`/api/v1/listings/${id}/booking-terms`).expect(200)).body;
    expect(terms.listing.ownerName).toBe('Olga');
  }, 120_000);
});
