import type { Server } from 'node:http';

/**
 * How long an unused connection stays open. It must outlast whoever keeps connections to us: if the API
 * closes first, a request sent at that very moment dies (`read ECONNRESET`: a 500 from the site's proxy, a
 * 502 from Render). Node's default is 5 s. Render's load balancer keeps them for up to 75 s, and Render
 * asks for 120 s here (render.com/tutorials/when-deploys-go-wrong/runtime-errors).
 */
const KEEP_ALIVE_MS = 120_000;
/** Time for a request's headers to arrive. Longer than KEEP_ALIVE_MS, so it never ends a connection first. */
const HEADERS_MS = 125_000;

/**
 * Keeps unused connections open longer than the proxies in front of the API do.
 *
 * `server.close()` ends the unused ones at once, but a connection busy at that moment would stay for
 * KEEP_ALIVE_MS after its answer. Render kills the process 30 s after asking it to stop, before the last
 * emails are sent (MailService), so once the server is closing, each connection ends with its answer.
 */
export function keepConnections(server: Server): void {
  server.keepAliveTimeout = KEEP_ALIVE_MS;
  server.headersTimeout = HEADERS_MS;
  server.on('request', (_req, res) => {
    res.once('close', () => {
      if (!server.listening) setImmediate(() => server.closeIdleConnections());
    });
  });
}
