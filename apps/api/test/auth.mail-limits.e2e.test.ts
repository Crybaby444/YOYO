import 'reflect-metadata';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { resetAccounts, resetDeals } from './support/db';
import { day } from './support/deals';
import { resetListings, seedListing, signedInClient } from './support/listings';
import { cookieValue, createTestApp, type TestApp } from './support/test-app';
import { seedUser, withIdentity } from './support/users';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Nobody can empty the day's mail alone, the API says so when it is
 * empty, a code cannot be guessed at for ever, and addresses do not stay in the codes table.
 */
describe('daily limits of sign-in codes and account mail', () => {
  let t: TestApp;

  async function start(env: Record<string, string> = {}): Promise<void> {
    t = await createTestApp({ env: { TRUST_PROXY_HOPS: '1', ...env } });
    await resetAccounts(t.prisma);
    await t.prisma.emailCode.deleteMany();
  }
  afterEach(() => t.close());

  const post = (path: string, body: object, ip = '203.0.113.1', cookie?: string) => {
    const req = request(t.server).post(`/api/v1/auth${path}`).set('X-Forwarded-For', ip);
    return (cookie ? req.set('Cookie', cookie) : req).send(body);
  };
  const ask = (email: string, ip?: string, cookie?: string) => post('/email-code', { email }, ip, cookie);

  /** Codes for one address from ever new network addresses, as fast as the hourly limits let it. */
  async function useUpTheDay(email: string) {
    for (let i = 1; i <= 10; i++) {
      await ask(email, `198.51.100.${i}`).expect(202);
      t.clock.advance(12 * MINUTE + 1);
    }
  }

  it('one email gets at most 10 codes in 24 hours, from any network address, known or not', async () => {
    await start();
    await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
    const answers = [];
    for (const email of ['anna@mail.lv', 'nobody@mail.lv']) {
      await useUpTheDay(email);
      const eleventh = await ask(email, '198.51.100.99');
      expect(eleventh.status).toBe(429);
      expect(eleventh.body.error.code).toBe('MAIL_DAY_LIMIT');
      answers.push(eleventh.body);
      await t.mailSent();
      expect(t.mail.to(email)).toHaveLength(10);
    }
    expect(answers[0]).toEqual(answers[1]);

    t.clock.advance(DAY - 10 * 12 * MINUTE); // the first of the later address's codes is a day old
    await ask('nobody@mail.lv', '198.51.100.98').expect(202);
  });

  it('the cap outlives a restart of the server', async () => {
    await start();
    await useUpTheDay('anna@mail.lv');
    const { clock } = t;
    await t.close();
    t = await createTestApp({ env: { TRUST_PROXY_HOPS: '1' } });
    t.clock.advance(clock.now().getTime() - t.clock.now().getTime());
    expect((await ask('anna@mail.lv', '198.51.100.99')).body.error.code).toBe('MAIL_DAY_LIMIT');
  });

  it('a stranger who uses up the codes locks nobody out: a known browser, the password and a reset still work', async () => {
    await start();
    const { password } = await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
    const signedIn = await post('/login', { email: 'anna@mail.lv', password }).expect(200);
    const device = `yoyo_dev=${cookieValue(signedIn.headers['set-cookie'], 'yoyo_dev')}`;
    await useUpTheDay('anna@mail.lv');
    await ask('anna@mail.lv', '198.51.100.99').expect(429);

    await ask('anna@mail.lv', '203.0.113.1', device).expect(202);
    await post('/login', { email: 'anna@mail.lv', password }, '203.0.113.50').expect(200);
    await post('/forgot-password', { email: 'anna@mail.lv' }, '203.0.113.50').expect(202);
    // The cookie opens nothing for another address.
    await useUpTheDay('eve@mail.lv');
    await ask('eve@mail.lv', '203.0.113.1', device).expect(429);
  });

  it('a known browser has its own limits: one a minute, 5 an hour, and 20 codes a day for the email in all', async () => {
    await start();
    const { password } = await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
    const signedIn = await post('/login', { email: 'anna@mail.lv', password }).expect(200);
    const device = `yoyo_dev=${cookieValue(signedIn.headers['set-cookie'], 'yoyo_dev')}`;
    const mine = () => ask('anna@mail.lv', '203.0.113.1', device);
    await mine().expect(202);
    await mine().expect(429);
    for (let i = 0; i < 4; i++) {
      t.clock.advance(MINUTE + 1);
      await mine().expect(202);
    }
    t.clock.advance(MINUTE + 1);
    expect((await mine()).body.error.code).toBe('RATE_LIMITED');
    t.clock.advance(HOUR);
    for (let i = 0; i < 15; i++) {
      t.clock.advance(12 * MINUTE + 1);
      await mine().expect(202);
    }
    t.clock.advance(12 * MINUTE + 1);
    expect((await mine()).body.error.code).toBe('MAIL_DAY_LIMIT');
  });

  it('one network address cannot empty the day’s mail: 40 account emails, whatever the way', async () => {
    await start({ MAIL_DAILY_LIMIT: '90' });
    let sent = 0;
    for (let i = 0; i < 20; i++, sent++) await ask(`p${i}@mail.lv`).expect(202);
    t.clock.advance(HOUR + MINUTE);
    for (let i = 0; i < 20; i++, sent++) {
      if (i === 10) t.clock.advance(MINUTE + 1);
      await post(
        '/register',
        withIdentity({ email: `r${i}@mail.lv`, password: 'correct horse', name: 'New' }),
      ).expect(201);
    }
    expect(sent).toBe(40);
    t.clock.advance(HOUR + MINUTE);
    expect((await ask('more@mail.lv')).body.error.code).toBe('MAIL_DAY_LIMIT');
    expect((await post('/forgot-password', { email: 'r1@mail.lv' })).body.error.code).toBe('MAIL_DAY_LIMIT');
    const one = withIdentity({ email: 'last@mail.lv', password: 'correct horse', name: 'New' });
    expect((await post('/register', one)).body.error.code).toBe('MAIL_DAY_LIMIT');
    // Everybody else goes on.
    await ask('real@mail.lv', '203.0.113.77').expect(202);
  });

  /** The device cookie an answer set, ready to send. */
  const deviceOf = (res: request.Response) =>
    `yoyo_dev=${cookieValue(res.headers['set-cookie'], 'yoyo_dev')}`;
  async function tokenIn(address: string): Promise<string> {
    await t.mailSent();
    return decodeURIComponent(/[?&]token=([^\s"&]+)/.exec(t.mail.to(address).at(-1)!.text)![1]!);
  }
  /** Strangers use up the password tries of an hour for this email. */
  async function fillTheHour(email: string) {
    for (let i = 1; i <= 20; i++)
      await post('/login', { email, password: 'nope-nope' }, `198.51.100.${i}`).expect(401);
    await post('/login', { email, password: 'nope-nope' }, '198.51.100.99').expect(429);
  }

  it('nor through accounts of its own, confirmed or not: known browsers count for the network address too', async () => {
    await start({ MAIL_DAILY_LIMIT: '90' });
    const own: { email: string; device: string }[] = [];
    for (let i = 0; i < 5; i++) {
      const email = `madeup${i}@nowhere.test`;
      const res = await post('/register', withIdentity({ email, password: 'correct horse', name: 'New' }));
      own.push({ email, device: deviceOf(res) });
      const { password } = await seedUser(t, { email: `own${i}@evil.test`, emailVerified: true });
      const login = await post('/login', { email: `own${i}@evil.test`, password }).expect(200);
      own.push({ email: `own${i}@evil.test`, device: deviceOf(login) });
      t.clock.advance(MINUTE + 1);
    }
    // Within an hour the ten could have 45 codes, on top of the five links above.
    for (let k = 0; k < 5; k++) {
      for (const { email, device } of own) await ask(email, undefined, device);
      t.clock.advance(MINUTE + 1);
    }
    await t.mailSent();
    expect(t.mail.sent).toHaveLength(40);
    await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
    await ask('real@mail.lv', '198.51.100.7').expect(202);
    await post('/forgot-password', { email: 'anna@mail.lv' }, '198.51.100.8').expect(202);
  });

  it('nor by way of price offers, which use the same budget: of what is left for account mail it gets 5', async () => {
    await start({ MAIL_DAILY_LIMIT: '50' }); // of 50, like of 90, deals get four fifths; less to send here
    await resetDeals(t.prisma);
    await resetListings(t);
    const owner = await signedInClient(t);
    const listing = await seedListing(t, owner.user, { status: 'PUBLISHED' });
    // Two accounts, each within its 20 offers a day: every offer is an email to the owner.
    for (let i = 0; i < 2; i++) {
      const renter = await signedInClient(t);
      for (let n = 0; n < 20; n++)
        await renter
          .post(`/listings/${listing.id}/offers`)
          .send({ start: day(t, 2), end: day(t, 4), dailyCents: 1200 })
          .expect(201);
    }
    await t.mailSent();
    expect(t.mail.sent).toHaveLength(40); // deals stop at four fifths

    await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
    for (let i = 0; i < 4; i++) await ask(`madeup${i}@nowhere.test`).expect(202);
    await post('/forgot-password', { email: 'anna@mail.lv' }).expect(202);
    expect((await ask('madeup4@nowhere.test')).body.error.code).toBe('MAIL_DAY_LIMIT');
    expect((await post('/forgot-password', { email: owner.email })).body.error.code).toBe('MAIL_DAY_LIMIT');
    // Everybody else goes on.
    await ask('real@mail.lv', '198.51.100.7').expect(202);
    await post('/forgot-password', { email: owner.email }, '198.51.100.8').expect(202);
    await resetDeals(t.prisma);
    await resetListings(t);
  });

  it('the browser of an account that never confirmed its email gets no codes of its own', async () => {
    await start();
    const me = withIdentity({ email: 'squat@mail.lv', password: 'correct horse', name: 'New' });
    const device = deviceOf(await post('/register', me).expect(201));
    await useUpTheDay('squat@mail.lv');
    expect((await ask('squat@mail.lv', undefined, device)).body.error.code).toBe('MAIL_DAY_LIMIT');
  });

  describe('a person’s own browser stays known', () => {
    it('after the confirmation link is opened in it', async () => {
      await start();
      const me = withIdentity({ email: 'anna@mail.lv', password: 'correct horse', name: 'Anna' });
      const before = deviceOf(await post('/register', me).expect(201));
      const token = await tokenIn('anna@mail.lv');
      t.clock.advance(5 * MINUTE);
      const device = deviceOf(await post('/verify-email', { token }, undefined, before).expect(200));
      t.clock.advance(5 * MINUTE);
      await fillTheHour('anna@mail.lv');
      const right = { email: 'anna@mail.lv', password: 'correct horse' };
      await post('/login', right, undefined, device).expect(200);
      t.clock.advance(HOUR);
      await useUpTheDay('anna@mail.lv');
      await ask('anna@mail.lv', undefined, device).expect(202);
    });

    it('after the link of an email change is opened in it', async () => {
      await start();
      const { password } = await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
      t.clock.advance(HOUR);
      const login = await post('/login', { email: 'anna@mail.lv', password }).expect(200);
      await request(t.server)
        .post('/api/v1/me/email-change')
        .set('Cookie', `yoyo_at=${cookieValue(login.headers['set-cookie'], 'yoyo_at')}`)
        .send({ newEmail: 'new@mail.lv', password })
        .expect(200);
      const token = await tokenIn('new@mail.lv');
      t.clock.advance(5 * MINUTE);
      const changed = await post('/confirm-email-change', { token }, undefined, deviceOf(login)).expect(200);
      await fillTheHour('new@mail.lv');
      await post('/login', { email: 'new@mail.lv', password }, undefined, deviceOf(changed)).expect(200);
    });

    it('after a reset link is opened in it, which confirms the email too', async () => {
      await start();
      const me = withIdentity({ email: 'anna@mail.lv', password: 'correct horse', name: 'Anna' });
      const before = deviceOf(await post('/register', me).expect(201));
      t.clock.advance(5 * MINUTE);
      await post('/forgot-password', { email: 'anna@mail.lv' }).expect(202);
      const reset = { token: await tokenIn('anna@mail.lv'), password: 'annas new horse' };
      const device = deviceOf(await post('/reset-password', reset, undefined, before).expect(200));
      await fillTheHour('anna@mail.lv');
      const right = { email: 'anna@mail.lv', password: 'annas new horse' };
      await post('/login', right, undefined, device).expect(200);
      // Whoever had the account before is a stranger to it now.
      await post('/login', right, '198.51.100.99', before).expect(429);
    });

    it('after the link is opened on another device: from its next session renewal', async () => {
      await start();
      const agent = request.agent(t.server);
      const me = withIdentity({ email: 'anna@mail.lv', password: 'correct horse', name: 'Anna' });
      await agent.post('/api/v1/auth/register').send(me).expect(201);
      const token = await tokenIn('anna@mail.lv');
      t.clock.advance(5 * MINUTE);
      const phone = await post('/verify-email', { token }, '203.0.113.60').expect(200);
      expect(phone.headers['set-cookie']).toBeUndefined(); // the link alone makes no browser known
      t.clock.advance(5 * MINUTE);
      const device = deviceOf(await agent.post('/api/v1/auth/refresh').expect(200));
      await fillTheHour('anna@mail.lv');
      await post('/login', { email: me.email, password: me.password }, undefined, device).expect(200);
    });
  });

  it('links a signed-in account can have sent count for its network address too', async () => {
    await start();
    const agent = request.agent(t.server);
    const as = (path: string, body: object = {}) =>
      agent.post(`/api/v1${path}`).set('X-Forwarded-For', '203.0.113.1').send(body);
    for (let i = 0; i < 20; i++) await ask(`p${i}@mail.lv`).expect(202);
    t.clock.advance(HOUR + MINUTE);
    for (let i = 20; i < 36; i++) await ask(`p${i}@mail.lv`).expect(202);
    const me = withIdentity({ email: 'eve@mail.lv', password: 'correct horse', name: 'Eve' });
    await as('/auth/register', me).expect(201); // 37
    await as('/auth/resend-verification').expect(202); // 38
    const change = { newEmail: 'x@evil.test', password: 'correct horse' };
    await as('/me/email-change', change).expect(200); // a link and a notice: 40
    t.clock.advance(MINUTE + 1);
    for (const [path, body] of [
      ['/auth/resend-verification', {}],
      ['/me/email-change', change],
      ['/me/email-change/resend', {}],
    ] as const) {
      const res = await as(path, body);
      expect([path, res.status, res.body.error?.code]).toEqual([path, 429, 'MAIL_DAY_LIMIT']);
    }
    await t.mailSent();
    expect(t.mail.sent).toHaveLength(40);
  });

  it('one email gets at most 10 reset links a day', async () => {
    await start();
    for (const email of ['anna@mail.lv', 'nobody@mail.lv']) {
      if (email === 'anna@mail.lv') await seedUser(t, { email });
      for (let i = 1; i <= 10; i++) {
        await post('/forgot-password', { email }, `198.51.100.${i}`).expect(202);
        t.clock.advance(15 * MINUTE);
      }
      const next = await post('/forgot-password', { email }, '198.51.100.99');
      expect(next.status).toBe(429);
      expect(next.body.error.code).toBe('MAIL_DAY_LIMIT');
    }
  });

  it('one network address gets 20 resets an hour, whatever the emails; ten people behind it are fine', async () => {
    await start({ MAIL_DAILY_LIMIT: '90' });
    // An office on a bad morning: ten people, each asks and asks again.
    for (let i = 0; i < 10; i++) {
      const { email } = await seedUser(t, { email: `office${i}@mail.lv`, emailVerified: true });
      await post('/forgot-password', { email }).expect(202);
      await post('/forgot-password', { email }).expect(202);
    }
    await t.mailSent();
    expect(t.mail.sent).toHaveLength(20);

    // The next one waits, the same for an address with an account and without.
    const { email } = await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
    const answers = [];
    for (const address of [email, 'nobody@nowhere.test']) {
      const res = await post('/forgot-password', { email: address });
      expect(res.status).toBe(429);
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      answers.push(res.body);
    }
    expect(answers[0].error.code).toBe('RATE_LIMITED');
    expect(answers[1]).toEqual(answers[0]);
    // Somebody elsewhere does not, and an hour later nobody does.
    await post('/forgot-password', { email }, '203.0.113.2').expect(202);
    t.clock.advance(HOUR);
    await post('/forgot-password', { email }).expect(202);
  });

  describe('when the day’s mail is used up', () => {
    it('says 503 for every address alike, sends nothing, and keeps the code sent before', async () => {
      await start({ MAIL_DAILY_LIMIT: '3' });
      await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
      for (const n of [1, 2]) await ask(`p${n}@mail.lv`, `198.51.100.${n}`).expect(202);
      await ask('anna@mail.lv', '198.51.100.3').expect(202);
      await t.mailSent();
      const code = /\b(\d{6})\b/.exec(t.mail.to('anna@mail.lv')[0]!.text)![1]!;
      t.clock.advance(MINUTE + 1);

      const known = await ask('anna@mail.lv', '198.51.100.4');
      const unknown = await ask('new@mail.lv', '198.51.100.5');
      expect(known.status).toBe(503);
      expect(known.body.error.code).toBe('MAIL_UNAVAILABLE');
      expect(unknown.status).toBe(503);
      expect(unknown.body).toEqual(known.body);
      const resets = await Promise.all(
        ['anna@mail.lv', 'new@mail.lv'].map((email) => post('/forgot-password', { email }, '198.51.100.6')),
      );
      expect(resets.map((r) => [r.status, r.body.error?.code])).toEqual([
        [503, 'MAIL_UNAVAILABLE'],
        [503, 'MAIL_UNAVAILABLE'],
      ]);
      await t.mailSent();
      expect(t.mail.sent).toHaveLength(3);
      // The refusal did not kill the code that is already in the mailbox.
      await post('/email-code/verify', { email: 'anna@mail.lv', code }).expect(200);
    });

    it('what was refused is not counted: after five 503 for a code, a reset from the same place goes out', async () => {
      await start({ MAIL_DAILY_LIMIT: '30' }); // 24 for deals, 28 for codes, the last 2 for people known here
      await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
      for (let i = 1; i <= 28; i++) await ask(`p${i}@mail.lv`, `198.51.100.${i}`).expect(202);
      for (let i = 0; i < 5; i++) await ask(`q${i}@mail.lv`).expect(503);
      await post('/forgot-password', { email: 'anna@mail.lv' }).expect(202);
      await t.mailSent();
      expect(t.mail.to('anna@mail.lv')).toHaveLength(1);
    });

    it('says 503 for the links of a signed-in person too, and leaves everything as it was', async () => {
      await start({ MAIL_DAILY_LIMIT: '3' });
      const me = await signedInClient(t, {
        email: 'eve@mail.lv',
        password: 'correct horse',
        emailVerified: false,
      });
      const change = { newEmail: 'new@mail.lv', password: 'correct horse' };
      await me.post('/me/email-change').send(change).expect(200); // a link and a notice
      await ask('p@mail.lv', '198.51.100.1').expect(202);
      t.clock.advance(MINUTE + 1);
      for (const [path, body] of [
        ['/auth/resend-verification', {}],
        ['/me/email-change/resend', {}],
        ['/me/email-change', { ...change, newEmail: 'other@mail.lv' }],
      ] as const) {
        const res = await me.post(path).send(body);
        expect([path, res.status, res.body.error?.code]).toEqual([path, 503, 'MAIL_UNAVAILABLE']);
      }
      await t.mailSent();
      expect(t.mail.sent).toHaveLength(3);
      // The link sent before is the one that waits.
      expect((await me.get('/me/email-change').expect(200)).body.pending.email).toBe('new@mail.lv');
      expect(await t.prisma.emailToken.count({ where: { userId: me.user.id, usedAt: null } })).toBe(1);
    });

    it('many at once: exactly as many 202 answers as emails', async () => {
      await start({ MAIL_DAILY_LIMIT: '5' });
      const answers = await Promise.all(
        Array.from({ length: 15 }, (_, i) => ask(`p${i}@mail.lv`, `198.51.100.${i + 1}`)),
      );
      await t.mailSent();
      expect(answers.filter((r) => r.status === 202)).toHaveLength(5);
      expect(answers.filter((r) => r.status === 503)).toHaveLength(10);
      expect(t.mail.sent).toHaveLength(5);
    });

    it('counts today’s codes after a restart too', async () => {
      await start({ MAIL_DAILY_LIMIT: '3' });
      for (const n of [1, 2, 3]) await ask(`p${n}@mail.lv`, `198.51.100.${n}`).expect(202);
      const { clock } = t;
      await t.close();
      t = await createTestApp({ env: { TRUST_PROXY_HOPS: '1', MAIL_DAILY_LIMIT: '3' } });
      t.clock.advance(clock.now().getTime() - t.clock.now().getTime());
      expect((await ask('p4@mail.lv', '198.51.100.4')).status).toBe(503);
    });

    it('a flood of codes to strangers leaves the last mails to known browsers and password resets', async () => {
      await start({ MAIL_DAILY_LIMIT: '30' }); // 2 of 30 are kept
      const { password } = await seedUser(t, { email: 'anna@mail.lv', emailVerified: true });
      const signedIn = await post('/login', { email: 'anna@mail.lv', password }).expect(200);
      const device = `yoyo_dev=${cookieValue(signedIn.headers['set-cookie'], 'yoyo_dev')}`;
      let accepted = 0;
      for (let i = 1; i <= 35; i++)
        if ((await ask(`p${i}@mail.lv`, `198.51.100.${i}`)).status === 202) accepted++;
      expect(accepted).toBe(28);
      await ask('anna@mail.lv', '203.0.113.9').expect(503);
      await ask('anna@mail.lv', '203.0.113.1', device).expect(202);
      await post('/forgot-password', { email: 'anna@mail.lv' }).expect(202);
      await t.mailSent();
      expect(t.mail.to('anna@mail.lv').map((m) => m.template)).toEqual(['sign-in-code', 'reset-password']);
    });
  });

  describe('addresses in the codes table (L4)', () => {
    it('go with the account', async () => {
      await start();
      const agent = request.agent(t.server);
      await ask('anna@mail.lv').expect(202);
      await ask('other@mail.lv').expect(202);
      await t.mailSent();
      await seedUser(t, { email: 'anna@mail.lv', password: null, emailVerified: true });
      const code = /\b(\d{6})\b/.exec(t.mail.to('anna@mail.lv')[0]!.text)![1]!;
      await agent.post('/api/v1/auth/email-code/verify').send({ email: 'anna@mail.lv', code }).expect(200);
      await agent.delete('/api/v1/me').expect(204);
      expect((await t.prisma.emailCode.findMany()).map((r) => r.email)).toEqual(['other@mail.lv']);
    });

    it('go after a day, when the next code is sent', async () => {
      await start();
      await ask('old@mail.lv').expect(202);
      t.clock.advance(DAY - MINUTE);
      await ask('young@mail.lv').expect(202);
      expect(await t.prisma.emailCode.count({ where: { email: 'old@mail.lv' } })).toBe(1);
      t.clock.advance(MINUTE + 1);
      await ask('new@mail.lv').expect(202);
      expect((await t.prisma.emailCode.findMany()).map((r) => r.email).sort()).toEqual([
        'new@mail.lv',
        'young@mail.lv',
      ]);
    });
  });
});
