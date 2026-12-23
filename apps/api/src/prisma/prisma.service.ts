import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ENV, type Env } from '../config/env';
import { PrismaClient } from '../generated/prisma/client';
import { limitedClient } from './limited-client';

/** How long a health probe may take before the database counts as down. */
const HEALTH_TIMEOUT_MS = 3000;
const DEFAULT_CONNECT_TIMEOUT_MS = 5000;
/**
 * No healthy statement takes this long: a transaction has 5 s (Prisma's default), and a wait for a row
 * lock ends when the transaction holding it does. The one longer transaction, the catalog sync at start,
 * is many short statements; only its wait for another instance's sync could reach the limit, and then
 * that other instance has done the work. Longer than IDLE_TIMEOUT_MS, so when the network dies one wait is
 * enough: the unused connections it took with it are gone before the first statement is given up.
 */
const DEFAULT_QUERY_TIMEOUT_MS = 30_000;
/**
 * An unused connection is closed after 10 s (pg's default, written down because we rely on it): long before
 * the free database falls asleep after 5 quiet minutes, so the first request after a sleep opens a new one.
 */
const IDLE_TIMEOUT_MS = 10_000;
/** A connection in constant use is replaced after half an hour, between two uses, never during one. */
const MAX_LIFETIME_S = 30 * 60;
/**
 * When the other side is quiet for 10 s, the operating system asks whether it is still there, and closes the
 * connection if nobody answers (Node asks 10 times, a second apart: about 20 s of silence in all). The system
 * under a slow database answers this, so it never cuts a running query. On a dead network it also ends a
 * COMMIT whose answer was lost: the caller gets an error though the transaction may be saved (limitedClient).
 */
const KEEP_ALIVE_AFTER_MS = 10_000;

type PrismaEnv = Pick<Env, 'DATABASE_URL'> &
  Partial<Pick<Env, 'DB_CONNECT_TIMEOUT_MS' | 'DB_QUERY_TIMEOUT_MS'>>;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(ENV) env: PrismaEnv) {
    // Prisma connects lazily on the first query, so the API still boots when the database is down.
    // The timeouts stop requests from hanging forever when the host does not answer at all, or stops
    // answering. All of them are on this side: nothing is set in the database, and `prisma migrate` has its
    // own connection, which none of this touches.
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS ?? DEFAULT_CONNECT_TIMEOUT_MS,
        idleTimeoutMillis: IDLE_TIMEOUT_MS,
        maxLifetimeSeconds: MAX_LIFETIME_S,
        keepAlive: true,
        keepAliveInitialDelayMillis: KEEP_ALIVE_AFTER_MS,
        Client: limitedClient(env.DB_QUERY_TIMEOUT_MS ?? DEFAULT_QUERY_TIMEOUT_MS),
      }),
    });
  }

  /**
   * Runs `SELECT 1` and answers within `timeoutMs`. Never throws, so callers can report degraded
   * health instead of crashing or hanging.
   */
  async isHealthy(timeoutMs = HEALTH_TIMEOUT_MS): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const tooSlow = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    const probe = this.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    );
    try {
      return await Promise.race([probe, tooSlow]);
    } finally {
      clearTimeout(timer);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
