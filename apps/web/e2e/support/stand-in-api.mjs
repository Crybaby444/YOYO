// A stand-in for the API that is away, in front of a real one. Local tests only.
//   STAND_IN_PORT     the address the site is built with (NEXT_PUBLIC_API_URL)
//   STAND_IN_CONTROL  GET /mode/<mode> switches it, GET /log lists what the site asked since the last switch
//   STAND_IN_TARGET   the real API's port, for `pass`
// Modes: hang (accepts and never answers), refuse (nobody listens), 500, 503, pass (the real API),
//   wake/<ms> (a database that slept: the first request wakes it, and whoever asks before <ms> are over waits
//   for the real API's answer). Its 200 goes out as 203, which Next does not keep: every page opened in this
//   mode is a first visit.
import http from 'node:http';

const port = Number(process.env.STAND_IN_PORT ?? 4132);
const control = Number(process.env.STAND_IN_CONTROL ?? 4134);
const target = Number(process.env.STAND_IN_TARGET ?? 4133);
let mode = process.env.STAND_IN_MODE ?? 'hang';
let wakeMs = 0;
let awake;
let log = [];

const api = http.createServer(async (req, res) => {
  log.push(`${req.method} ${req.url}`);
  if (mode === 'hang') return;
  const waking = mode === 'wake';
  if (waking) await (awake ??= new Promise((done) => setTimeout(done, wakeMs)));
  if (waking || mode === 'pass') {
    const upstream = http.request(
      { host: 'localhost', port: target, method: req.method, path: req.url, headers: req.headers },
      (answer) => {
        res.writeHead(waking && answer.statusCode === 200 ? 203 : answer.statusCode, answer.headers);
        answer.pipe(res);
      },
    );
    upstream.on('error', () => res.destroy());
    req.pipe(upstream);
    return;
  }
  res.writeHead(Number(mode), { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: { code: 'INTERNAL', message: 'The stand-in API is away' } }));
});

async function apply(next, ms = 0) {
  mode = next;
  wakeMs = Number(ms);
  awake = undefined;
  log = [];
  if (mode === 'refuse') {
    if (api.listening) {
      api.closeAllConnections();
      await new Promise((done) => api.close(done));
    }
    return;
  }
  // Requests left hanging end here, as they do when a real API restarts.
  api.closeAllConnections();
  if (!api.listening) await new Promise((done) => api.listen(port, done));
}

http
  .createServer(async (req, res) => {
    const [, what, next, ms] = (req.url ?? '').split('/');
    if (what === 'mode' && next) await apply(next, ms);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(what === 'log' ? log : { mode }));
  })
  .listen(control);

await apply(mode);
