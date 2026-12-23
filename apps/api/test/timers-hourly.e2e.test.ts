import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localDate, localDateIn } from '@yoyo/domain';
import { TimersService } from '../src/timers/timers.service';
import { resetAccounts, resetDeals } from './support/db';
import { act, again, cardToken, day, requestBooking, returnedDeal, step } from './support/deals';
import { resetListings, seedListing, signedInClient, type Client } from './support/listings';
import { createTestApp, type TestApp } from './support/test-app';

/**
 * What changes when the due work runs once an hour, on the hour, instead of every 10 minutes. Each
 * reminder case plays the same deal at both paces: every reminder has to go, once. Without the look-ahead in
 * RemindersService the hourly pace loses the ones whose time is shorter than an hour.
 */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ZONE = 'Europe/Riga';

// One case plays up to four days of runs: more than the usual 5 seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let t: TestApp;
let timers: TimersService;
let owner: Client;
let renter: Client;

beforeAll(async () => {
  t = await createTestApp();
  timers = t.app.get(TimersService);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetDeals(t.prisma);
  await resetListings(t);
  await resetAccounts(t.prisma);
  owner = await signedInClient(t);
  renter = await signedInClient(t);
});

/** The moment it is `hhmm` in Riga, `offset` days from the test clock's today. */
function riga(offset: number, hhmm: string): Date {
  const date = addDays(localDate(day(t, 0)), offset);
  const found = ['+02:00', '+03:00']
    .map((zone) => new Date(`${date}T${hhmm}:00${zone}`))
    .find(
      (at) =>
        localDateIn(at, ZONE) === date &&
        at.toLocaleTimeString('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }) === hhmm,
    );
  if (!found) throw new Error(`no ${hhmm} on ${date}`);
  return found;
}

/** Moves the clock to `at` and signs both people in again (access tokens last 15 minutes). */
async function moveTo(at: Date): Promise<void> {
  const ms = at.getTime() - t.clock.now().getTime();
  expect(ms).toBeGreaterThanOrEqual(0);
  t.clock.advance(ms);
  owner = await again(t, owner);
  renter = await again(t, renter);
}

/** The timers at every full `pace` minutes of the clock until `end` (included). */
async function runUntil(end: Date, pace: number): Promise<void> {
  const every = pace * MINUTE;
  for (;;) {
    const next = (Math.floor(t.clock.now().getTime() / every) + 1) * every;
    if (next > end.getTime()) break;
    t.clock.advance(next - t.clock.now().getTime());
    expect((await timers.runDue()).failed).toBe(0);
  }
}

const sent = (event: string) => t.prisma.notification.count({ where: { event } });

async function paid(from: number, to: number): Promise<string> {
  const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
  const { id } = await requestBooking(t, renter, listing.id, from, to);
  await step(owner, id, { type: 'ACCEPT' });
  await step(renter, id, { type: 'SIGN' });
  await step(owner, id, { type: 'SIGN' });
  await step(renter, id, { type: 'PAY', method: 'CARD', cardToken: await cardToken(renter) });
  return id;
}

describe.each([10, 60])('reminders when the timers run every %i minutes', (pace) => {
  it.each(['08:00', '08:10', '08:30', '08:45'])(
    'the handover, of a deal paid at %s the day before',
    async (paidAt) => {
      await moveTo(riga(1, paidAt));
      await paid(1, 3);
      await runUntil(riga(1, '00:00'), pace);
      expect(await sent('REMINDER_START')).toBe(2); // both people, once each
    },
  );

  it.each(['08:10', '08:30', '08:45'])(
    'the return, of an item received at %s the day before its last day',
    async (receivedAt) => {
      const id = await paid(2, 3);
      await moveTo(riga(2, receivedAt));
      await step(owner, id, { type: 'MARK_HANDED_OVER' });
      await step(renter, id, { type: 'CONFIRM_RECEIVED' });
      await runUntil(riga(1, '00:00'), pace);
      expect(await sent('REMINDER_END')).toBe(2);
    },
  );

  it('the handover and the return of a deal paid days ahead', async () => {
    await moveTo(riga(1, '14:37'));
    const id = await paid(2, 4);
    await runUntil(riga(2, '09:07'), pace);
    expect(await sent('REMINDER_START')).toBe(2);
    await moveTo(riga(0, '09:07'));
    await step(owner, id, { type: 'MARK_HANDED_OVER' });
    await step(renter, id, { type: 'CONFIRM_RECEIVED' });
    await runUntil(riga(2, '00:00'), pace);
    expect(await sent('REMINDER_END')).toBe(2);
  });

  it.each(['12:00', '12:01', '12:29', '12:59'])(
    'a request sent at %s for days ahead: the owner is nudged before it expires',
    async (at) => {
      await moveTo(riga(1, at));
      const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
      await requestBooking(t, renter, listing.id, 5, 6);
      await runUntil(riga(2, '00:00'), pace);
      expect(await sent('REMINDER_ANSWER')).toBe(1);
    },
  );

  it.each(['20:30', '21:10', '21:30'])(
    'a request sent at %s for today (it expires at midnight): the owner is nudged',
    async (at) => {
      await moveTo(riga(1, at));
      const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
      await requestBooking(t, renter, listing.id, 0, 1);
      await runUntil(riga(1, '01:00'), pace);
      expect(await sent('REMINDER_ANSWER')).toBe(1);
    },
  );

  it.each([
    ['REMINDER_PAY', false],
    ['REMINDER_SIGN', true],
  ] as const)('%s when that turn starts at 21:30 on the first day', async (event, signs) => {
    await moveTo(riga(1, '21:20'));
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
    const { id } = await requestBooking(t, renter, listing.id, 0, 1);
    if (!signs) await moveTo(riga(0, '21:30'));
    await step(owner, id, { type: 'ACCEPT' });
    if (signs) {
      await moveTo(riga(0, '21:30'));
      await step(renter, id, { type: 'SIGN' });
    }
    await runUntil(riga(1, '01:00'), pace);
    expect(await sent(event)).toBe(1);
  });

  it.each(['10:20', '20:30', '23:40'])('the review, of a deal completed at %s', async (at) => {
    const id = await returnedDeal(t, owner, renter);
    await moveTo(riga(1, at));
    // The inspection window may have closed on the way: the point is when the deal was completed.
    const { status } = await t.prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(status).toBe('RETURNED');
    await step(owner, id, { type: 'ALL_FINE' });
    await moveTo(riga(3, '00:00')); // nothing is due in the first days (timers.e2e.test.ts)
    await runUntil(riga(2, '00:00'), pace);
    expect(await sent('REMINDER_REVIEW')).toBe(2);
  });
});

describe('the hourly run looks ahead only for a window that closes before the next run', () => {
  /** The local time in Riga a deal was reminded at, or null. */
  const remindedAt = async (
    id: string,
    field: 'startRemindedAt' | 'endRemindedAt' | 'deadlineRemindedAt',
  ) => {
    const at = (await t.prisma.booking.findUniqueOrThrow({ where: { id } }))[field];
    return at && at.toLocaleTimeString('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
  };

  it.each([
    ['07:30', '20:00'], // open since 19:30: the ordinary rule
    ['06:30', '19:00'],
    ['08:59', '20:00'], // opens at 20:59: an hour early at most
    ['09:00', null], // would open at 21:00, when reminders stop: none, as before
    ['11:00', null],
  ])('a deal paid at %s the day before the handover is reminded at %s', async (paidAt, expected) => {
    await moveTo(riga(1, paidAt));
    const id = await paid(1, 3);
    await runUntil(riga(1, '00:00'), 60);
    expect(await remindedAt(id, 'startRemindedAt')).toBe(expected);
    expect(await sent('REMINDER_START')).toBe(expected ? 2 : 0);
  });

  it.each([
    ['08:59', '20:00'],
    ['09:00', null],
  ])('an item received at %s the day before the last day: the return at %s', async (receivedAt, expected) => {
    const id = await paid(2, 3);
    await moveTo(riga(2, receivedAt));
    await step(owner, id, { type: 'MARK_HANDED_OVER' });
    await step(renter, id, { type: 'CONFIRM_RECEIVED' });
    await runUntil(riga(1, '00:00'), 60);
    expect(await remindedAt(id, 'endRemindedAt')).toBe(expected);
  });

  it.each([
    ['20:59', '23:00'], // open since 22:59: the ordinary rule
    ['21:59', '23:00'], // opens at 23:59
    ['22:00', null], // would open at midnight, with the deadline: none, as before
  ])('a request sent at %s that expires at midnight is nudged at %s', async (at, expected) => {
    await moveTo(riga(1, at));
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
    const { id } = await requestBooking(t, renter, listing.id, 0, 1);
    await runUntil(riga(1, '01:00'), 60);
    expect(await remindedAt(id, 'deadlineRemindedAt')).toBe(expected);
    expect(await sent('REMINDER_ANSWER')).toBe(expected ? 1 : 0);
  });

  // Counted back from the deadline (12:30 on an ordinary day): on the day the clocks change, 24 hours after
  // 12:30 is 11:30 or 13:30.
  it.each([
    [165, 30], // open for the last 45 minutes: the 12:00 run is in time, so nothing goes at 11:00
    [140, 30], // open for the last 20 minutes: only the 12:00 run can send it
    [120, null], // would open at the deadline itself
  ])(
    'a contract signed %i min before the deadline to pay: the owner is nudged %s min before it',
    async (signedBefore, nudgedBefore) => {
      await moveTo(riga(1, '12:30'));
      const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
      const { id } = await requestBooking(t, renter, listing.id, 5, 6);
      await step(owner, id, { type: 'ACCEPT' });
      const booking = () => t.prisma.booking.findUniqueOrThrow({ where: { id } });
      const deadline = (await booking()).timerDueAt!;
      expect(deadline.getTime() - t.clock.now().getTime()).toBe(24 * HOUR);
      const before = (minutes: number) => new Date(deadline.getTime() - minutes * MINUTE);
      await moveTo(before(signedBefore));
      await step(renter, id, { type: 'SIGN' });
      await runUntil(before(-90), 60);
      expect((await booking()).deadlineRemindedAt).toEqual(nudgedBefore && before(nudgedBefore));
      expect(await sent('REMINDER_SIGN')).toBe(nudgedBefore ? 1 : 0);
    },
  );
});

describe('the gap between a deadline and the run that handles it', () => {
  const status = async (id: string) => (await t.prisma.booking.findUniqueOrThrow({ where: { id } })).status;
  const later = async (ms: number) => moveTo(new Date(t.clock.now().getTime() + ms));
  const requested = async (from = 5, to = 6) => {
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
    const { id } = await requestBooking(t, renter, listing.id, from, to);
    return { id, listingId: listing.id };
  };

  it.each(['ACCEPT', 'DECLINE'])('an expired request cannot be answered: %s', async (type) => {
    const { id } = await requested();
    await later(24 * HOUR + 59 * MINUTE);
    const view = (await owner.get(`/bookings/${id}`)).body.booking;
    expect(view).toMatchObject({ status: 'REQUESTED', actions: [] });
    expect(await act(owner, id, { type })).toMatchObject({
      status: 409,
      body: { error: { code: 'DEADLINE_PASSED' } },
    });
    expect(await status(id)).toBe('EXPIRED');
  });

  it('an expired request holds no days, but the renter cannot ask for the item again until the run', async () => {
    const { id, listingId } = await requested();
    await later(24 * HOUR + MINUTE);
    const terms = (await renter.get(`/listings/${listingId}/booking-terms`)).body;
    expect(terms.blocked).toEqual([]);
    const ask = () => renter.post('/bookings').send({ listingId, start: day(t, 5), end: day(t, 6) });
    const refused = await ask();
    expect(refused.status).toBe(409);
    expect(await status(id)).toBe('REQUESTED');
    await timers.runDue();
    expect((await ask()).status).toBe(201);
  });

  it.each(['RENTER_SIGN', 'OWNER_SIGN', 'PAY', 'CANCEL'])(
    'an accepted booking past its deadline takes no step (%s) and charges nothing',
    async (what) => {
      const { id } = await requested();
      await step(owner, id, { type: 'ACCEPT' });
      if (what !== 'RENTER_SIGN') await step(renter, id, { type: 'SIGN' });
      if (what === 'PAY' || what === 'CANCEL') await step(owner, id, { type: 'SIGN' });
      await later(24 * HOUR + 59 * MINUTE);
      const [who, event]: [Client, Record<string, unknown>] =
        what === 'PAY'
          ? [renter, { type: 'PAY', method: 'CARD', cardToken: await cardToken(renter) }]
          : what === 'CANCEL'
            ? [renter, { type: 'CANCEL', reason: 'Plans changed.' }]
            : [what === 'OWNER_SIGN' ? owner : renter, { type: 'SIGN' }];
      expect(await act(who, id, event)).toMatchObject({
        status: 409,
        body: { error: { code: 'DEADLINE_PASSED' } },
      });
      expect(await status(id)).toBe('EXPIRED');
      expect(await t.prisma.payment.count()).toBe(0);
    },
  );

  it('an unpaid booking keeps its days taken for others until the run', async () => {
    const { id, listingId } = await requested();
    await step(owner, id, { type: 'ACCEPT' });
    await later(24 * HOUR + 59 * MINUTE);
    const other = await signedInClient(t);
    const ask = () => other.post('/bookings').send({ listingId, start: day(t, 4), end: day(t, 5) });
    expect((await ask()).status).toBe(409);
    await timers.runDue();
    expect(await status(id)).toBe('EXPIRED');
    expect((await ask()).status).toBe(201);
  });

  it('an expired offer cannot be accepted or booked, with no run at all', async () => {
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
    const offer = async () =>
      (
        await renter
          .post(`/listings/${listing.id}/offers`)
          .send({ start: day(t, 2), end: day(t, 3), dailyCents: 1000 })
          .expect(201)
      ).body.offer.id as string;
    const waiting = await offer();
    await later(24 * HOUR + MINUTE);
    expect((await owner.post(`/offers/${waiting}/accept`)).status).toBe(409);
    const start = day(t, 2);
    const end = day(t, 3);
    const accepted = await offer();
    await owner.post(`/offers/${accepted}/accept`).expect(200);
    await moveTo(riga(3, '00:01'));
    expect(
      (await renter.post('/bookings').send({ listingId: listing.id, offerId: accepted, start, end })).status,
    ).toBeGreaterThanOrEqual(400);
    expect(await t.prisma.booking.count()).toBe(0);
  });
});
