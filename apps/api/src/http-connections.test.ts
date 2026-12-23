import { Agent, createServer, get, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { keepConnections } from './http-connections';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let server: Server;
/** Like the site's proxy: keeps its connections and never closes one by itself. */
let agent: Agent;

const start = async () => {
  server = createServer((req, res) => {
    setTimeout(() => res.end('ok'), req.url === '/slow' ? 500 : 0);
  });
  keepConnections(server);
  agent = new Agent({ keepAlive: true });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
};

/** Resolves with whether the request went over a connection used before. */
const ask = (path = '/') =>
  new Promise<boolean>((resolve, reject) => {
    const { port } = server.address() as AddressInfo;
    const req = get({ port, host: '127.0.0.1', path, agent }, (res) => {
      res.resume().on('end', () => resolve(req.reusedSocket));
    }).on('error', reject);
  });

afterEach(() => {
  agent.destroy();
  server.closeAllConnections();
  server.close();
});

describe('keepConnections', () => {
  it('keeps an idle connection longer than the load balancer does (75 s)', async () => {
    await start();
    expect(server.keepAliveTimeout).toBeGreaterThan(75_000);
    expect(server.headersTimeout).toBeGreaterThan(server.keepAliveTimeout);
    await ask();
    await sleep(6_500); // Node's own 5 s, and the second it adds, are over
    expect(await ask()).toBe(true);
  }, 15_000);

  it('stops at once when nothing is in flight, and right after the answer when something is', async () => {
    await start();
    await ask();
    const slow = ask('/slow');
    await sleep(100);
    const began = Date.now();
    await new Promise((resolve) => server.close(resolve));
    expect(Date.now() - began).toBeLessThan(3_000);
    await slow; // it was answered, not cut
  }, 15_000);
});
