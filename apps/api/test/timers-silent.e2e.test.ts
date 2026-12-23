import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingsService } from '../src/bookings/bookings.service';
import { LedgerService } from '../src/ledger/ledger.service';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../src/payments/payment.provider';
import { TimersService, type TimersRun } from '../src/timers/timers.service';
import { resetAccounts, resetDeals } from './support/db';
import { startDbProxy, type DbProxy } from './support/db-proxy';
import { requestBooking, returnedDeal } from './support/deals';
import { resetListings, seedListing, signedInClient, type Client } from './support/listings';
import { createTestApp, type TestApp } from './support/test-app';

const HOUR = 3_600_000;
/** How long `tick` waits in these tests (5 minutes in production). */
const PATIENCE = 3_000;

let proxy: DbProxy;
let t: TestApp;
let timers: TimersService;
/** The provider's own `refund`, so that the spies count each call once. */
let sendRefund: PaymentProvider['refund'];
let owner: Client;
let renter: Client;
/** Three requests nobody answered and one deal nobody inspected: four deadlines and one refund to a card. */
let deals: string[];

/** The app behind a connection that can fall silent; `queryLimit` is DB_QUERY_TIMEOUT_MS. */
async function start(queryLimit: number): Promise<void> {
  proxy = await startDbProxy(process.env['DATABASE_URL']!);
  t = await createTestApp({ env: { DATABASE_URL: proxy.url, DB_QUERY_TIMEOUT_MS: String(queryLimit) } });
  timers = t.app.get(TimersService);
  const provider = t.app.get<PaymentProvider>(PAYMENT_PROVIDER);
  sendRefund = provider.refund.bind(provider);
  await resetDeals(t.prisma);
  await resetListings(t);
  await resetAccounts(t.prisma);
  await t.prisma.serverError.deleteMany();
  owner = await signedInClient(t);
  renter = await signedInClient(t);
  deals = [await returnedDeal(t, owner, renter)];
  for (let i = 0; i < 3; i++) {
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
    deals.push((await requestBooking(t, renter, listing.id, 5, 6)).id);
  }
  await t.mailSent();
  t.mail.sent.length = 0;
  t.clock.advance(48 * HOUR + 1);
}

const timeouts = async () =>
  Object.fromEntries(
    (
      await t.prisma.bookingEvent.groupBy({ by: ['bookingId'], where: { type: 'TIMEOUT' }, _count: true })
    ).map((row) => [row.bookingId, row._count]),
  );
const firedDeals = async () => Object.keys(await timeouts()).sort();
const statuses = async () =>
  (await t.prisma.booking.findMany({ where: { id: { in: deals } } })).map((b) => b.status).sort();

/** Every deadline fired once, the deposit went back once, nobody was written to twice, the books are right. */
async function expectAllDoneOnce(refund: ReturnType<typeof vi.spyOn>): Promise<void> {
  expect(await timeouts()).toEqual(Object.fromEntries(deals.map((id) => [id, 1])));
  expect(await statuses()).toEqual(['COMPLETED', 'EXPIRED', 'EXPIRED', 'EXPIRED']);
  expect(await t.prisma.paymentRefund.findMany()).toMatchObject([{ amountCents: 5_000, status: 'DONE' }]);
  expect(refund).toHaveBeenCalledTimes(1);
  await t.mailSent();
  const letters = t.mail.sent.map((m) => `${m.to} ${m.subject} ${m.text}`);
  expect(letters.length).toBeGreaterThan(0);
  expect(new Set(letters).size).toBe(letters.length);
  expect(await t.app.get(LedgerService).audit()).toEqual({
    sumOfAll: 0,
    mismatched: [],
    unbalancedOperations: [],
    negative: [],
  });
}

/** Resolves when every run begun so far has ended, given up or not. */
const allRuns: Promise<TimersRun>[] = [];

beforeEach(() => {
  allRuns.length = 0;
});

afterEach(async () => {
  vi.restoreAllMocks();
  proxy.resume();
  await Promise.allSettled(allRuns);
  await t.close();
  await proxy.close();
});

/** Notes every run, so the tests can wait for one that `tick` gave up. */
function watchRuns(): void {
  const runDue = timers.runDue.bind(timers);
  vi.spyOn(timers, 'runDue').mockImplementation((options) => {
    const run = runDue(options);
    allRuns.push(run);
    return run;
  });
}

/** Gives transactions a minute instead of Prisma's 5 s, so the late run can still save after it wakes up. */
function longTransactions(): void {
  const transaction = t.prisma.$transaction.bind(t.prisma) as (...args: unknown[]) => Promise<unknown>;
  vi.spyOn(t.prisma, '$transaction').mockImplementation(((work: unknown, options?: object) =>
    transaction(work, { timeout: 60_000, ...options })) as never);
}

/**
 * Makes the connection fall silent once: in the middle of the first deal (its id comes back in `deal`), or
 * right after a refund was sent.
 */
function fallSilentIn(where: 'deal' | 'refund'): { deal?: string } {
  const silent: { deal?: string } = {};
  if (where === 'deal') {
    const bookings = t.app.get(BookingsService);
    const decideAndSave = bookings.decideAndSave.bind(bookings);
    vi.spyOn(bookings, 'decideAndSave').mockImplementationOnce((...args) => {
      silent.deal = args[1].id;
      proxy.silence({ inTransaction: true });
      return decideAndSave(...args);
    });
    return silent;
  }
  vi.spyOn(t.app.get<PaymentProvider>(PAYMENT_PROVIDER), 'refund').mockImplementationOnce(async (input) => {
    const sent = await sendRefund(input);
    proxy.silence({ inTransaction: true });
    return sent;
  });
  return silent;
}

const refundSpy = () => vi.spyOn(t.app.get<PaymentProvider>(PAYMENT_PROVIDER), 'refund');

describe('the hourly run when its connection goes silent', () => {
  it.each(['deal', 'refund'] as const)(
    'is given up, the next one does the rest, and the late one repeats nothing (silent in the %s)',
    async (where) => {
      await start(10 * 60_000); // no help from the query limit: the late run stays alive
      watchRuns();
      longTransactions();
      const refund = refundSpy();
      const silent = fallSilentIn(where);

      await timers.tick('scheduled', PATIENCE);
      await vi.waitFor(async () =>
        expect(await t.prisma.serverError.findMany()).toMatchObject([
          { method: 'JOB', path: 'timers', message: expect.stringContaining('still going') },
        ]),
      );

      // The next hour, with the late run still holding its row: everything else gets done, that row is not touched.
      await timers.tick('scheduled', 60_000);
      expect(allRuns).toHaveLength(2);
      expect(await firedDeals()).toEqual(deals.filter((id) => id !== silent.deal).sort());
      expect(refund).toHaveBeenCalledTimes(1);
      expect((await t.prisma.paymentRefund.findFirstOrThrow()).status).toBe(
        where === 'refund' ? 'PENDING' : 'DONE',
      );

      // The late run wakes up beside a third one and saves what it held.
      proxy.resume();
      await timers.tick('scheduled', 60_000);
      const late = await allRuns[0];
      expect(late).toMatchObject({ failed: 0, fired: where === 'refund' ? 4 : 1 });
      await expectAllDoneOnce(refund);
      expect(await t.prisma.serverError.count()).toBe(1);
    },
    60_000,
  );

  it('goes on by itself at the query limit; the deal it lost is fired by the next run', async () => {
    await start(1_500);
    const refund = refundSpy();
    const silent = fallSilentIn('deal');
    expect(await timers.runDue()).toMatchObject({ fired: 3, failed: 1 });
    expect(await firedDeals()).toEqual(deals.filter((id) => id !== silent.deal).sort());
    proxy.resume(); // the database notices that the other side is gone and rolls back
    await vi.waitFor(async () => expect((await timers.runDue()).fired).toBe(1), { timeout: 10_000 });
    await expectAllDoneOnce(refund);
  }, 60_000);
});
