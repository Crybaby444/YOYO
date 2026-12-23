import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ErrorLogService } from '../common/error-log.service';
import { ActivityService } from '../activity/activity.service';
import type { TimerKind } from '@yoyo/domain';
import { BookingRulesService } from '../bookings/booking-rules.service';
import { BookingsService } from '../bookings/bookings.service';
import { CLOCK, type Clock } from '../clock/clock';
import { ENV, type Env } from '../config/env';
import { OffersService } from '../offers/offers.service';
import { MoneyOutService } from '../payments/money-out.service';
import { PrismaService } from '../prisma/prisma.service';
import { nextHourlyRun } from './next-run';
import { RemindersService } from './reminders.service';

const DAY = 24 * 3_600_000;
/**
 * How long `tick` waits for its run. A run takes seconds; one still going after this waits for something
 * that does not answer. That can be a COMMIT while the other side still answers keep-alive probes, such as a
 * proxy in front of a stopped database: nothing else ends that wait (see limitedClient).
 */
const RUN_LIMIT_MS = 5 * 60_000;

export interface TimersRun {
  /** Deals whose deadline fired. */
  fired: number;
  /** Deals that could not be handled (logged); the next run tries them again. */
  failed: number;
  offersExpired: number;
  /** Refunds and payouts sent (or retried). */
  moneyJobs: number;
  keysForgotten: number;
  /** Deals whose people were reminded: tomorrow's handover or return, a request or booking about to expire, a review. */
  reminders: number;
  /** Stopped at the limit or the time budget with deadlines still due. */
  more: boolean;
}

/**
 * Fires due deadlines of deals (plan 8, Task 10), then sends the day-before reminders (RemindersService). Render's free server sleeps, so nothing waits in
 * memory: the deadline is in the row (`timerDueAt`), and this runs at every start and whenever the
 * scheduled GitHub workflow calls POST /internal/timers/run. Safe to run late, twice or at once: rows are
 * taken one by one with FOR UPDATE SKIP LOCKED, and the domain ignores a TIMEOUT that is not armed or due.
 */
@Injectable()
export class TimersService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Timers');
  private ticking = false;
  private next: NodeJS.Timeout | undefined;

  constructor(
    private readonly errorLog: ErrorLogService,
    private readonly activity: ActivityService,
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly rules: BookingRulesService,
    private readonly offers: OffersService,
    private readonly moneyOut: MoneyOutService,
    private readonly reminders: RemindersService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Pick<Env, 'NODE_ENV'>,
  ) {}

  /**
   * At start, in the background: a server that slept catches up without delaying its first answer. Then,
   * while it is awake, on every full hour of the clock. Every caller (the external cron and the GitHub
   * workflow too) aims at minute 0, so the database wakes once an hour and can sleep in between: every 10
   * minutes kept it awake all day and used up its monthly hours (owner, 2026-12-22). A run waits for the one
   * before it, but not for ever (`tick`); SKIP LOCKED keeps runs that do overlap safe, here, across
   * instances and alongside the other callers.
   */
  onApplicationBootstrap(): void {
    if (this.env.NODE_ENV === 'test') return;
    void this.tick('start-up');
    this.runAt(this.nextHour());
  }

  private nextHour(): number {
    return nextHourlyRun(this.clock.now()).getTime();
  }

  /**
   * One run at `at`, then on the hour after it. A timer may wake a moment before the clock says so; a run
   * then would miss a deadline at midnight for a whole hour, so it waits out the rest.
   */
  private runAt(at: number): void {
    this.next = setTimeout(
      () => {
        if (this.clock.now().getTime() < at) return this.runAt(at);
        void this.tick('scheduled');
        this.runAt(this.nextHour());
      },
      Math.max(1, at - this.clock.now().getTime()),
    );
    this.next.unref();
  }

  onApplicationShutdown(): void {
    clearTimeout(this.next);
  }

  /**
   * One run in the background; skipped while the last one is still going. After `limitMs` it stops waiting
   * for its run, so that one silent connection cannot stop all later hours. The late run is left alone: it
   * may still finish beside the next one, as two instances do, because every row is taken once.
   */
  async tick(kind: 'start-up' | 'scheduled', limitMs = RUN_LIMIT_MS): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), limitMs);
      timer.unref();
    });
    try {
      if ((await Promise.race([this.loggedRun(kind), limit])) === 'late') {
        const error = new Error(
          `The ${kind} run of the deal deadlines is still going after ${limitMs / 1000} s; the next one will not wait for it`,
        );
        this.logger.error(error.message);
        // Not waited for: the database may be what does not answer.
        void this.errorLog.record(error, 'JOB', 'timers');
      }
    } finally {
      clearTimeout(timer);
      this.ticking = false;
    }
  }

  /** `runDue`, logged at start-up and whenever it did something. Never throws. */
  private async loggedRun(kind: 'start-up' | 'scheduled'): Promise<void> {
    try {
      const run = await this.runDue();
      const did = run.fired + run.failed + run.offersExpired + run.moneyJobs + run.reminders > 0;
      if (kind === 'start-up' || did) this.logger.log(`${kind} run: ${JSON.stringify(run)}`);
    } catch (error) {
      this.logger.error(`${kind} run failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async runDue({
    limit = 200,
    budgetMs = 20_000,
  }: { limit?: number; budgetMs?: number } = {}): Promise<TimersRun> {
    const startedAt = performance.now();
    const skip: string[] = [];
    let fired = 0;
    let failed = 0;
    let more = false;
    for (;;) {
      if (fired + failed >= limit || performance.now() - startedAt > budgetMs) {
        more = true;
        break;
      }
      let current: string | undefined;
      try {
        const result = await this.fireNext(skip, (id) => (current = id));
        if (result === null) break;
        if (result.changed) fired++;
        else skip.push(result.id);
      } catch (error) {
        failed++;
        if (current !== undefined) skip.push(current);
        this.logger.error(
          `deadline of booking ${current ?? '?'} failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
        );
        if (current === undefined) break;
      }
    }
    const offersExpired = await this.offers.expireDue();
    const moneyJobs = await this.moneyOut.processPending();
    // A reminder that fails must not hold up refunds and payouts (above) or the clean-up (below).
    const reminders = await this.reminders.sendDue().catch((error: unknown) => {
      this.logger.error(
        `reminders failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
      return 0;
    });
    const { count: keysForgotten } = await this.prisma.idempotencyKey.deleteMany({
      where: { createdAt: { lt: new Date(this.clock.now().getTime() - DAY) } },
    });
    // Server errors older than 30 days go.
    await this.errorLog.prune();
    // Activity older than 180 days goes (GDPR: kept no longer than the admin needs it).
    await this.activity.prune();
    return { fired, failed, offersExpired, moneyJobs, keysForgotten, reminders, more };
  }

  /** Fires the deadline of the most overdue deal nobody else is handling; null when none is due. */
  private async fireNext(
    skip: readonly string[],
    taking: (id: string) => void,
  ): Promise<{ id: string; changed: boolean } | null> {
    const now = this.clock.now();
    const settings = await this.rules.settings();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const [due] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Booking"
        WHERE "timerDueAt" <= ${now} AND NOT (id = ANY(${[...skip]}::text[]))
        ORDER BY "timerDueAt", id
        LIMIT 1
        FOR UPDATE SKIP LOCKED`;
      if (!due) return null;
      taking(due.id);
      const row = await this.bookings.lockedRow(tx, due.id);
      const timer = row.timerKind as TimerKind;
      const saved = await this.bookings.decideAndSave(
        tx,
        row,
        { kind: 'SYSTEM' },
        { type: 'TIMEOUT', timer },
        { now, settings },
      );
      return { id: due.id, changed: saved.changed, after: saved.after };
    });
    if (outcome === null) return null;
    await this.bookings.afterCommit(outcome.after);
    return { id: outcome.id, changed: outcome.changed };
  }
}
