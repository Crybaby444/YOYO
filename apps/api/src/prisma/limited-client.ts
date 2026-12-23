import { constants } from 'node:os';
import type { Duplex } from 'node:stream';
import { Client } from 'pg';

/** The shape Prisma's adapter knows as a socket timeout: callers get P1008, not a raw driver error. */
const noAnswer = (limitMs: number) =>
  Object.assign(new Error(`The database gave no answer in ${limitMs} ms; its connection was closed`), {
    code: 'ETIMEDOUT',
    errno: -constants.errno.ETIMEDOUT,
    syscall: 'read',
  });

/**
 * A pg client that gives a statement up after `limitMs` by closing the connection.
 *
 * Not pg's own `query_timeout`: that one only stops waiting and leaves the connection as it is. Inside a
 * transaction Prisma then sends ROLLBACK behind the unfinished statement, gives up on that too and puts the
 * connection back in the pool with the transaction still open, so the next COMMIT on it, from another
 * request, saves half of the failed one (silent-connection.test.ts). A closed connection cannot be handed
 * on, and Postgres rolls back whatever was open on it.
 *
 * This class sets no limit on COMMIT: once it is sent, only its answer tells whether the database saved the
 * transaction. A dead network still ends it, through keep-alive (PrismaService) or a reset, and then the
 * caller gets an error for a transaction that may be saved: an uploaded photo's file is deleted while its row
 * stays, and a person sees an error for a payment that went through. That payment is not refunded: its unique
 * `Payment.providerRef` stops MoneyOutService.giveBack before it calls the provider.
 */
export function limitedClient(limitMs: number): typeof Client {
  return class LimitedClient extends Client {
    // pg declares one overload per calling style; this one passes them all through.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    override query(...args: any[]): any {
      const query = super.query.bind(this) as (...args: unknown[]) => unknown;
      const [statement] = args as [string | { text?: string } | undefined];
      if ((typeof statement === 'string' ? statement : statement?.text) === 'COMMIT') return query(...args);

      const timer = setTimeout(() => {
        const { stream } = (this as unknown as { connection: { stream: Duplex } }).connection;
        stream.destroy(noAnswer(limitMs));
      }, limitMs);
      const answered = () => clearTimeout(timer);

      // The pool passes a callback, a transaction awaits the promise.
      const callback: unknown = args.at(-1);
      if (typeof callback === 'function') {
        return query(...args.slice(0, -1), (...result: unknown[]) => {
          answered();
          callback(...result);
        });
      }
      const result = query(...args) as Promise<unknown>;
      result.then(answered, answered);
      return result;
    }
  };
}
