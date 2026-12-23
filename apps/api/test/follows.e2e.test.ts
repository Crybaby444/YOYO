import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetAccounts, resetDeals } from './support/db';
import { resetListings, seedListing, signedInClient, type Client } from './support/listings';
import { createTestApp, type TestApp } from './support/test-app';

describe('following people, their feed and finding people', () => {
  let t: TestApp;
  let olga: Client;
  let janis: Client;
  let admin: Client;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDeals(t.prisma);
    await resetListings(t);
    await resetAccounts(t.prisma);
    t.clock.advance(60 * 60_000);
    olga = await signedInClient(t, { name: 'Olga Kalniņa', username: 'olga.k' });
    janis = await signedInClient(t, { name: 'Jānis Ozols' });
    admin = await signedInClient(t, { name: 'Ada', role: 'ADMIN' });
  });

  afterAll(async () => {
    await t.close();
  });

  it('follows and unfollows; the profile counts followers', async () => {
    await request(t.server).post(`/api/v1/users/${olga.user.id}/follow`).expect(401);
    await janis.post(`/users/${janis.user.id}/follow`).expect(409);
    await janis.post(`/users/${admin.user.id}/follow`).expect(404); // staff have no public profile to follow
    await janis.post(`/users/${olga.user.id}/follow`).expect(204);
    await janis.post(`/users/${olga.user.id}/follow`).expect(204); // twice is once
    const profile = (await request(t.server).get(`/api/v1/users/${olga.user.id}`).expect(200)).body;
    expect(profile.user).toMatchObject({ followers: 1, following: 0 });
    expect((await janis.get('/me/following/ids').expect(200)).body.ids).toEqual([olga.user.id]);
    expect((await janis.get('/me/following').expect(200)).body.items).toEqual([
      expect.objectContaining({ id: olga.user.id, name: `@${olga.user.username}`, followers: 1 }),
    ]);
    await janis.delete(`/users/${olga.user.id}/follow`).expect(204);
    expect(
      (await request(t.server).get(`/api/v1/users/${olga.user.id}`).expect(200)).body.user.followers,
    ).toBe(0);
  });

  it('anyone sees who follows a person and whom they follow, newest first; blocked people are left out', async () => {
    const rita = await signedInClient(t, { name: 'Rita Ozola' });
    await janis.post(`/users/${olga.user.id}/follow`).expect(204);
    t.clock.advance(60_000);
    await rita.post(`/users/${olga.user.id}/follow`).expect(204);
    await olga.post(`/users/${janis.user.id}/follow`).expect(204);
    const followers = (await request(t.server).get(`/api/v1/users/${olga.user.id}/followers`).expect(200))
      .body.items;
    expect(followers.map((p: { name: string }) => p.name)).toEqual([
      `@${rita.user.username}`,
      `@${janis.user.username}`,
    ]);
    const following = (await request(t.server).get(`/api/v1/users/${olga.user.id}/following`).expect(200))
      .body.items;
    expect(following).toEqual([
      expect.objectContaining({ id: janis.user.id, name: `@${janis.user.username}` }),
    ]);
    await t.prisma.user.update({ where: { id: rita.user.id }, data: { blockedAt: new Date() } });
    expect(
      (await request(t.server).get(`/api/v1/users/${olga.user.id}/followers`).expect(200)).body.items,
    ).toHaveLength(1);
    await request(t.server).get(`/api/v1/users/${admin.user.id}/followers`).expect(404); // staff have no public profile
  });

  it('a new item from someone you follow reaches your feed and your bell', async () => {
    await janis.post(`/users/${olga.user.id}/follow`).expect(204);
    const old = await seedListing(t, olga.user, { status: 'PUBLISHED', title: 'Old drill' });
    // Published by its owner at once: there is no review step (owner, 2026-12-18).
    const pending = await seedListing(t, olga.user, { status: 'DRAFT', title: 'New ladder' });
    await olga.post(`/listings/${pending.id}/submit`).expect(200);
    const feed = (await janis.get('/me/following/feed').expect(200)).body;
    expect(feed.total).toBe(2);
    expect(feed.items.map((i: { id: string }) => i.id)).toEqual(expect.arrayContaining([old.id, pending.id]));
    expect(feed.items[0].owner).toEqual({
      id: olga.user.id,
      name: '@olga.k',
      firstName: 'Olga',
      username: 'olga.k',
    });
    const bell = (await janis.get('/me/notifications').expect(200)).body.items;
    expect(bell).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'FOLLOW', event: 'NEW_LISTING', listingId: pending.id }),
      ]),
    );
  });

  it('finds people by username only: whole or from the start, with or without @, any case, never staff', async () => {
    await janis.post(`/users/${olga.user.id}/follow`).expect(204);
    const names = async (q: string) =>
      (
        await request(t.server)
          .get(`/api/v1/people?q=${encodeURIComponent(q)}`)
          .expect(200)
      ).body.items.map((p: { username: string }) => p.username);
    expect(await names('olga.k')).toEqual(['olga.k']);
    expect(await names('olg')).toEqual(['olga.k']);
    expect(await names('@olga')).toEqual(['olga.k']);
    expect(await names('@OLGA.K')).toEqual(['olga.k']);
    expect(await names('OlG')).toEqual(['olga.k']);
    // staff never show, even by their handle
    expect(await names(admin.user.username ?? 'ada')).toEqual([]);
    await request(t.server).get('/api/v1/people?q=a').expect(400);
  });

  it('refuses a zero byte in the query with a 400, not a 500', async () => {
    for (const q of ['ab%00cd', '%00ab', 'ab%00', '%40ab%00']) {
      const res = await request(t.server).get(`/api/v1/people?q=${q}`);
      expect(res.status, q).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    }
  });

  it('does not find people by first name, surname or email', async () => {
    const email = olga.email;
    for (const q of [
      'Olga Kalniņa',
      'Kalniņa',
      'kalnina',
      'Kalniņ',
      'Jānis',
      'Ozols',
      'ozol',
      email,
      email.split('@')[0]!,
    ]) {
      const found = (
        await request(t.server)
          .get(`/api/v1/people?q=${encodeURIComponent(q)}`)
          .expect(200)
      ).body.items;
      expect(
        found.filter((p: { username: string }) => p.username === olga.user.username),
        q,
      ).toEqual([]);
    }
    expect((await request(t.server).get('/api/v1/people?q=ozols').expect(200)).body.items).toEqual([]);
  });

  it('renting and lending need the two ticks (18 or older, the data consent); given once in the profile', async () => {
    const google = await signedInClient(t, {
      name: 'Gina Google',
      adultConfirmed: false,
      dataConsent: false,
    });
    const listing = await seedListing(t, olga.user, { status: 'PUBLISHED' });
    const tomorrow = new Date(t.clock.now().getTime() + 3 * 86_400_000).toISOString().slice(0, 10);
    const asked = await google
      .post('/bookings')
      .set('Idempotency-Key', 'k-incomplete-1')
      .send({ listingId: listing.id, start: tomorrow, end: tomorrow });
    expect(asked.status).toBe(409);
    expect(asked.body.error).toMatchObject({
      code: 'PROFILE_INCOMPLETE',
      details: { adult: false, dataConsent: false, username: true },
    });
    await google.patch('/me').send({ adult: false }).expect(400);
    const done = (await google.patch('/me').send({ adult: true, dataConsent: true }).expect(200)).body.user;
    expect(done).toMatchObject({ adultConfirmed: true, dataConsent: true });
    await google.patch('/me').send({ username: 'olga.k' }).expect(409);
    expect((await google.patch('/me').send({ username: 'Gina.G' }).expect(200)).body.user.username).toBe(
      'gina.g',
    );
  });
});
