import { createServer, connect, type AddressInfo, type Socket } from 'node:net';

interface Link {
  client: Socket;
  upstream: Socket;
  silent: boolean;
  /** As the database last said: a transaction is open on this connection. */
  inTransaction: boolean;
}

/** The end of an answer (ReadyForQuery) inside an open transaction. */
const READY_IN_TRANSACTION = Buffer.from([0x5a, 0, 0, 0, 5, 0x54]);

export interface DbProxy {
  /** `databaseUrl` with this proxy's address in place of the database's. */
  url: string;
  /** How many connections are open through the proxy now. */
  open(): number;
  /**
   * From now on the open connections say nothing in either direction and stay open, like a network that
   * drops every packet. New connections work. With `inTransaction` only those with an open transaction.
   */
  silence(options?: { inTransaction?: boolean }): void;
  /** Requests still reach the database, but its answers do not come back. */
  muteAnswers(): void;
  /** Everything held back arrives, in order, and all connections work again. */
  resume(): void;
  close(): Promise<void>;
}

/**
 * A TCP proxy to the test database that can fall silent, as a suspended Neon or a cut network does: no
 * error, no end of the connection, no answer. Only the network is imitated; the database is the real one.
 */
export async function startDbProxy(databaseUrl: string): Promise<DbProxy> {
  const target = new URL(databaseUrl);
  const links = new Set<Link>();

  const server = createServer((client) => {
    const upstream = connect(Number(target.port || 5432), target.hostname);
    const link: Link = { client, upstream, silent: false, inTransaction: false };
    links.add(link);
    // A paused socket keeps what arrives for later, so `resume` delivers it.
    client.pipe(upstream);
    upstream.pipe(client);
    upstream.on(
      'data',
      (chunk: Buffer) => (link.inTransaction = chunk.subarray(-6).equals(READY_IN_TRANSACTION)),
    );
    const end = () => {
      links.delete(link);
      client.destroy();
      upstream.destroy();
    };
    for (const socket of [client, upstream]) {
      socket.on('error', end);
      socket.on('close', end);
    }
  });
  const hold = (link: Link) => {
    link.silent = true;
    link.client.unpipe(link.upstream);
    link.client.pause();
    link.upstream.unpipe(link.client);
    link.upstream.pause();
  };

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = new URL(databaseUrl);
  url.hostname = '127.0.0.1';
  url.port = String((server.address() as AddressInfo).port);

  return {
    url: url.href,
    open: () => links.size,
    silence: ({ inTransaction = false } = {}) => {
      for (const link of links) if (!inTransaction || link.inTransaction) hold(link);
    },
    muteAnswers: () => {
      for (const link of links) {
        link.silent = true;
        link.upstream.unpipe(link.client);
        link.upstream.pause();
      }
    },
    resume: () => {
      for (const link of links) {
        if (!link.silent) continue;
        link.silent = false;
        link.client.pipe(link.upstream);
        link.upstream.pipe(link.client);
      }
    },
    close: async () => {
      for (const { client, upstream } of [...links]) {
        client.destroy();
        upstream.destroy();
      }
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
