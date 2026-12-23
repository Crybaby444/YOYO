import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import lv from '../src/mail/i18n/lv.json';
import { SmtpMailProvider } from '../src/mail/smtp-mail.provider';
import { resetAccounts } from './support/db';
import { categoryId, resetListings, seedListing, signedInClient, type Client } from './support/listings';
import { mailbox } from './support/mailbox';
import { createTestApp, type TestApp } from './support/test-app';

describe('listing moderation', () => {
  let t: TestApp;
  let admin: Client;
  let anna: Client;

  beforeAll(async () => {
    // Real SMTP into Mailpit: the emails are checked as they arrive.
    t = await createTestApp({
      mailProvider: new SmtpMailProvider(
        process.env['SMTP_URL'] ?? 'smtp://localhost:1025',
        'Yoyo <no-reply@yoyo.local>',
      ),
    });
  });

  beforeEach(async () => {
    await resetListings(t);
    await resetAccounts(t.prisma);
    t.clock.advance(60 * 60_000);
    admin = await signedInClient(t, { role: 'ADMIN', name: 'Admin' });
    anna = await signedInClient(t, { name: 'Anna', locale: 'lv' });
  });

  afterAll(async () => {
    await t.close();
  });

  describe('access', () => {
    it('is for administrators only: a user, even the owner, gets 403', async () => {
      const listing = await seedListing(t, anna.user, { status: 'PUBLISHED' });
      for (const res of [
        await anna.get('/admin/listings'),
        await anna.post(`/admin/listings/${listing.id}/takedown`).send({ reason: 'Not on Yoyo' }),
      ]) {
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('AUTH_FORBIDDEN');
      }
      expect((await t.prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe(
        'PUBLISHED',
      );
    });
  });

  describe('no pre-moderation (owner, 2026-12-18)', () => {
    it('has no approve or reject step any more: those endpoints are gone', async () => {
      const listing = await seedListing(t, anna.user, { status: 'PENDING_REVIEW' });
      await admin
        .post(`/admin/listings/${listing.id}/approve`)
        .send({ version: listing.version })
        .expect(404);
      await admin
        .post(`/admin/listings/${listing.id}/reject`)
        .send({ reason: 'Please add a photo of the charger.', version: listing.version })
        .expect(404);
    });

    it('lists published listings by default (no review queue), oldest first, 20 a page, with the owner', async () => {
      const ids: string[] = [];
      for (let i = 0; i < 22; i++) {
        ids.push(
          (
            await seedListing(t, anna.user, {
              status: 'PUBLISHED',
              submittedAt: new Date(t.clock.now().getTime() + i * 1000),
            })
          ).id,
        );
      }
      await seedListing(t, anna.user, { status: 'PENDING_REVIEW' });

      const first = await admin.get('/admin/listings').expect(200);
      expect(first.body.total).toBe(22);
      expect(first.body.items.map((item: { id: string }) => item.id)).toEqual(ids.slice(0, 20));
      expect(first.body.items[0]).toMatchObject({
        status: 'PUBLISHED',
        lat: 56.949651,
        owner: { id: anna.user.id, name: 'Anna', email: anna.email },
      });
      const second = await admin.get('/admin/listings?page=2').expect(200);
      expect(second.body.items.map((item: { id: string }) => item.id)).toEqual(ids.slice(20));
      expect((await admin.get('/admin/listings?status=PENDING_REVIEW').expect(200)).body.total).toBe(1);
    });
  });

  describe('the «Other» queue and moving a listing to another category', () => {
    it('lists what is filed under «Other», in every live status, and nothing else', async () => {
      const other = await categoryId(t, 'other');
      const waiting = await seedListing(t, anna.user, {
        status: 'PENDING_REVIEW',
        categoryId: other,
        attributes: { included: 'Case' },
      });
      const live = await seedListing(t, anna.user, {
        status: 'PUBLISHED',
        categoryId: other,
        attributes: {},
      });
      await seedListing(t, anna.user, { status: 'DRAFT', categoryId: other, attributes: {} });
      await seedListing(t, anna.user, { status: 'PENDING_REVIEW' });

      const res = await admin.get('/admin/listings?category=other').expect(200);
      expect(res.body.items.map((item: { id: string }) => item.id).sort()).toEqual(
        [waiting.id, live.id].sort(),
      );
      expect(res.body.total).toBe(2);
      expect(
        (await admin.get('/admin/listings?category=other&status=PUBLISHED').expect(200)).body.items,
      ).toHaveLength(1);
      await anna.get('/admin/listings?category=other').expect(403);
    });

    it('a listing in «Other» is published like any other', async () => {
      const draft = await seedListing(t, anna.user, {
        status: 'DRAFT',
        categoryId: await categoryId(t, 'other'),
        attributes: { included: 'Charger' },
      });
      const res = await anna.post(`/listings/${draft.id}/submit`).expect(200);
      expect(res.body.listing.status).toBe('PUBLISHED');
    });

    it('moves a listing, keeps its status, drops attribute values the new category does not know, and emails the owner', async () => {
      const listing = await seedListing(t, anna.user, {
        status: 'PUBLISHED',
        categoryId: await categoryId(t, 'other'),
        attributes: { included: 'Two batteries' },
      });
      const drills = await categoryId(t, 'drills-drivers');

      const res = await admin
        .post(`/admin/listings/${listing.id}/category`)
        .send({ categoryId: drills, version: listing.version })
        .expect(200);

      expect(res.body.listing).toMatchObject({
        status: 'PUBLISHED',
        categoryId: drills,
        attributes: { included: 'Two batteries' },
        version: listing.version + 1,
      });
      await t.mailSent();
      const mail = await mailbox.latestTo(anna.email);
      expect(mail.subject).toBe(lv.listingMoved.subject);
      expect(mail.text).toContain('Urbjmašīnas un skrūvgrieži');
      expect(mail.html).toContain(`${t.env.WEB_ORIGIN}/lv/listings/${listing.id}/edit?step=attributes`);
    });

    it('refuses a category with subcategories, the same category, a stale version, an archived or own listing', async () => {
      const other = await categoryId(t, 'other');
      const listing = await seedListing(t, anna.user, {
        status: 'PUBLISHED',
        categoryId: other,
        attributes: {},
      });
      const move = (categoryId: string, version = listing.version, id = listing.id) =>
        admin.post(`/admin/listings/${id}/category`).send({ categoryId, version });

      expect((await move(await categoryId(t, 'tools')).expect(400)).body.error.fields).toHaveProperty(
        'categoryId',
      );
      expect((await move(other).expect(400)).body.error.fields).toHaveProperty('categoryId');
      expect((await move(await categoryId(t, 'saws'), listing.version + 5).expect(409)).body.error.code).toBe(
        'INVALID_STATUS',
      );
      const archived = await seedListing(t, anna.user, {
        status: 'ARCHIVED',
        categoryId: other,
        attributes: {},
      });
      await move(await categoryId(t, 'saws'), archived.version, archived.id).expect(409);
      const own = await seedListing(t, admin.user, {
        status: 'PUBLISHED',
        categoryId: other,
        attributes: {},
      });
      await move(await categoryId(t, 'saws'), own.version, own.id).expect(403);
      await anna
        .post(`/admin/listings/${listing.id}/category`)
        .send({ categoryId: await categoryId(t, 'saws'), version: listing.version })
        .expect(403);
    });
  });
});
