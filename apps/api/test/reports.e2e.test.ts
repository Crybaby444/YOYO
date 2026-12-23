import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import lv from '../src/mail/i18n/lv.json';
import { resetAccounts, resetDeals } from './support/db';
import { resetListings, seedListing, signedInClient, type Client } from './support/listings';
import { createTestApp, type TestApp } from './support/test-app';

describe('complaints about items, people and messages (spec §5)', () => {
  let t: TestApp;
  let owner: Client;
  let renter: Client;
  let admin: Client;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDeals(t.prisma);
    await resetListings(t);
    await resetAccounts(t.prisma);
    t.clock.advance(60 * 60_000);
    owner = await signedInClient(t, { name: 'Olga' });
    renter = await signedInClient(t, { name: 'Rita' });
    admin = await signedInClient(t, { name: 'Ada', role: 'ADMIN' });
  });

  afterAll(async () => {
    await t.close();
  });

  it('takes a complaint about an item once, never about your own, and needs words for "other"', async () => {
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED', title: 'Suspicious drill' });
    await request(t.server)
      .post('/api/v1/reports')
      .send({ target: 'LISTING', id: listing.id, reason: 'SCAM' })
      .expect(401);
    await renter
      .post('/reports')
      .send({ target: 'LISTING', id: listing.id, reason: 'SCAM', note: 'Asks to pay outside Yoyo' })
      .expect(201);
    await renter.post('/reports').send({ target: 'LISTING', id: listing.id, reason: 'SCAM' }).expect(409);
    await owner.post('/reports').send({ target: 'LISTING', id: listing.id, reason: 'SCAM' }).expect(409);
    await renter
      .post('/reports')
      .send({ target: 'USER', id: owner.user.id, reason: 'OTHER', note: '' })
      .expect(400);
    await renter.post('/reports').send({ target: 'LISTING', id: 'nope', reason: 'SCAM' }).expect(404);
  });

  it('takes a complaint about a message only from a side of that conversation', async () => {
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
    const { conversation } = (await renter.post(`/listings/${listing.id}/conversation`).expect(200)).body;
    const { message } = (
      await owner
        .post(`/conversations/${conversation.id}/messages`)
        .send({ text: 'Pay me on Revolut instead' })
        .expect(201)
    ).body;
    const stranger = await signedInClient(t, { name: 'Sam' });
    await stranger.post('/reports').send({ target: 'MESSAGE', id: message.id, reason: 'SCAM' }).expect(404);
    await renter.post('/reports').send({ target: 'MESSAGE', id: message.id, reason: 'SCAM' }).expect(201);
  });

  it('queues complaints for administrators with what they are about, and closes them with a note', async () => {
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED', title: 'Suspicious drill' });
    await renter
      .post('/reports')
      .send({ target: 'LISTING', id: listing.id, reason: 'PROHIBITED', note: 'Looks stolen' })
      .expect(201);
    await renter.get('/admin/reports').expect(403);
    const queue = (await admin.get('/admin/reports').expect(200)).body;
    expect(queue.total).toBe(1);
    expect(queue.items[0]).toMatchObject({
      target: 'LISTING',
      reason: 'PROHIBITED',
      note: 'Looks stolen',
      status: 'OPEN',
      reporter: { name: 'Rita' },
      subject: { id: listing.id, label: 'Suspicious drill', userId: owner.user.id },
    });
    expect((await admin.get('/admin/overview').expect(200)).body.reports).toEqual({ open: 1 });
    await admin
      .post(`/admin/reports/${queue.items[0].id}/close`)
      .send({ status: 'RESOLVED', resolution: 'Listing hidden' })
      .expect(200);
    expect((await admin.get('/admin/reports').expect(200)).body.total).toBe(0);
    const closed = (await admin.get('/admin/reports?status=RESOLVED').expect(200)).body.items[0];
    expect(closed).toMatchObject({ status: 'RESOLVED', resolution: 'Listing hidden' });
    await admin
      .post(`/admin/reports/${queue.items[0].id}/close`)
      .send({ status: 'DISMISSED', resolution: 'again' })
      .expect(409);
  });

  describe('moderation is reports only (owner, 2026-12-18)', () => {
    it('a listing goes live with no review; a report about it reaches the moderator queue', async () => {
      const draft = await seedListing(t, owner.user, { status: 'DRAFT', title: 'Cheap phone' });
      await owner.post(`/listings/${draft.id}/submit`).expect(200);
      expect((await admin.get('/admin/reports').expect(200)).body.total).toBe(0);

      await renter
        .post('/reports')
        .send({ target: 'LISTING', id: draft.id, reason: 'MISLEADING', note: 'Photos are from the web' })
        .expect(201);

      const queue = (await admin.get('/admin/reports').expect(200)).body;
      expect(queue.items).toEqual([
        expect.objectContaining({
          target: 'LISTING',
          status: 'OPEN',
          subject: { id: draft.id, label: 'Cheap phone', userId: owner.user.id },
        }),
      ]);
      expect((await admin.get('/admin/overview').expect(200)).body.reports).toEqual({ open: 1 });
    });

    it('dismissing a report leaves the listing live and tells the owner nothing', async () => {
      const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
      await renter
        .post('/reports')
        .send({ target: 'LISTING', id: listing.id, reason: 'OTHER', note: 'Looks too cheap' })
        .expect(201);
      const [report] = (await admin.get('/admin/reports').expect(200)).body.items;
      await admin
        .post(`/admin/reports/${report.id}/close`)
        .send({ status: 'DISMISSED', resolution: 'Nothing wrong with it' })
        .expect(200);
      expect((await t.prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe(
        'PUBLISHED',
      );
      expect((await owner.get('/me/notifications').expect(200)).body.items).toHaveLength(0);
      await t.mailSent();
      expect(t.mail.to(owner.email)).toHaveLength(0);
    });

    it('taking a reported listing down rejects it with the reason, tells the owner by bell and email, and resolves every open report about it', async () => {
      const olga = await signedInClient(t, { name: 'Olga', locale: 'lv' });
      const listing = await seedListing(t, olga.user, { status: 'PUBLISHED', title: 'Fake drill' });
      const other = await seedListing(t, olga.user, { status: 'PUBLISHED', title: 'Real ladder' });
      const sam = await signedInClient(t, { name: 'Sam' });
      await renter.post('/reports').send({ target: 'LISTING', id: listing.id, reason: 'SCAM' }).expect(201);
      await sam
        .post('/reports')
        .send({ target: 'LISTING', id: listing.id, reason: 'PROHIBITED' })
        .expect(201);
      await sam
        .post('/reports')
        .send({ target: 'LISTING', id: other.id, reason: 'OTHER', note: 'Looks odd to me' })
        .expect(201);
      t.mail.sent.length = 0;

      await renter.post(`/admin/listings/${listing.id}/takedown`).send({ reason: 'Not yours' }).expect(403);
      await admin
        .post(`/admin/listings/${listing.id}/takedown`)
        .send({ reason: 'The photos are of another item.' })
        .expect(200);

      expect(await t.prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'The photos are of another item.',
      });
      const page = (await request(t.server).get(`/api/v1/catalog/listings/${listing.id}`).expect(200)).body;
      expect(page.item.available).toBe(false);
      expect((await olga.get('/me/notifications').expect(200)).body.items[0]).toMatchObject({
        kind: 'LISTING',
        event: 'REJECTED',
        listingId: listing.id,
      });
      await t.mailSent();
      const [mail] = t.mail.to(olga.email);
      expect(mail?.subject).toBe(lv.listingRejected.subject);
      expect(mail?.text).toContain('The photos are of another item.');
      expect(mail?.html).toContain(`${t.env.WEB_ORIGIN}/lv/listings/${listing.id}/edit`);

      // Both reports about it are closed with the reason; the one about the other item stays open.
      const open = (await admin.get('/admin/reports').expect(200)).body.items;
      expect(open.map((r: { subject: { id: string } }) => r.subject.id)).toEqual([other.id]);
      const resolved = (await admin.get('/admin/reports?status=RESOLVED').expect(200)).body.items;
      expect(resolved).toHaveLength(2);
      for (const r of resolved)
        expect(r).toMatchObject({
          subject: { id: listing.id },
          resolution: 'The photos are of another item.',
        });

      // The owner fixes it and publishes again: live at once; a new report starts a new round.
      await olga.post(`/listings/${listing.id}/submit`).expect(200);
      expect((await t.prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe(
        'PUBLISHED',
      );
      await admin.post(`/admin/listings/${listing.id}/takedown`).send({ reason: 'Still wrong.' }).expect(200);
      await admin.post(`/admin/listings/${listing.id}/takedown`).send({ reason: 'Again' }).expect(409);
    });

    it('several reports never hide a listing by themselves: only a moderator acts', async () => {
      const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
      for (let i = 0; i < 5; i++) {
        const someone = await signedInClient(t);
        await someone
          .post('/reports')
          .send({ target: 'LISTING', id: listing.id, reason: 'SCAM' })
          .expect(201);
      }
      expect((await t.prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe(
        'PUBLISHED',
      );
      expect((await admin.get('/admin/reports').expect(200)).body.total).toBe(5);
    });
  });
});
