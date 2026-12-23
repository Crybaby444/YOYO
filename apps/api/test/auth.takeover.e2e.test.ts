import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import { PasswordService } from '../src/auth/password.service';
import { hashToken, RefreshTokenService } from '../src/auth/refresh-token.service';
import type { Prisma } from '../src/generated/prisma/client';
import { resetAccounts } from './support/db';
import { googleEnv, startFakeGoogle, type FakeGoogle } from './support/fake-google';
import { testImages } from './support/images';
import { signedInClient, type Client } from './support/listings';
import { cookieValue, createTestApp, type TestApp } from './support/test-app';
import { withIdentity } from './support/users';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const VICTIM = 'victim@mail.lv';
const ATTACKER = 'attacker@evil.test';
const PASSWORD = 'attacker horse';

/**
 * Somebody registers with an address that is not theirs and leaves things
 * behind on the unconfirmed account. When the owner of the mailbox arrives, by email code, Google, Apple or a
 * password reset, nothing of that may still open the account, or speak or be paid in the owner's name.
 */
describe('the owner of a mailbox takes back an account somebody else registered with it', () => {
  let t: TestApp;
  let google: FakeGoogle;

  const post = (path: string, body: object = {}) => request(t.server).post(`/api/v1${path}`).send(body);

  beforeAll(async () => {
    google = await startFakeGoogle(() => t?.clock.now() ?? new Date());
    t = await createTestApp({ env: googleEnv(google) });
  });

  beforeEach(async () => {
    await resetAccounts(t.prisma);
    await t.prisma.emailCode.deleteMany();
    t.mail.sent.length = 0;
    t.clock.advance(DAY + MINUTE);
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    await t.close();
    await google.close();
  });

  async function linkIn(address: string, template: string): Promise<string> {
    await t.mailSent();
    const mail = t.mail.sent.filter((m) => m.to === address && m.template === template).at(-1);
    if (!mail) throw new Error(`no ${template} to ${address}`);
    return decodeURIComponent(/[?&]token=([^\s"&]+)/.exec(mail.text)![1]!);
  }

  async function codeIn(address: string): Promise<string> {
    await post('/auth/email-code', { email: address }).expect(202);
    await t.mailSent();
    return /\b(\d{6})\b/.exec(t.mail.to(address).at(-1)!.text)![1]!;
  }

  /** The attacker registers the victim's address through the real form; their session is a cookie agent. */
  async function squat() {
    const agent = request.agent(t.server);
    const res = await agent
      .post('/api/v1/auth/register')
      .send(withIdentity({ email: VICTIM, password: PASSWORD, name: 'Somebody Else' }))
      .expect(201);
    return { agent, userId: res.body.user.id as string };
  }

  /** The whole round trip through (the fake) Google in this browser; returns where the callback sends it. */
  async function throughGoogle(agent: ReturnType<typeof request.agent>): Promise<string> {
    google.signInAs({ sub: 'google-victim', email: VICTIM, email_verified: true, name: 'Victim' });
    const start = await agent.get('/api/v1/auth/google?returnTo=/');
    const consent = await fetch(start.headers['location'] as string, { redirect: 'manual' });
    const back = new URL(consent.headers.get('location')!);
    const callback = await agent.get(`${back.pathname}${back.search}`).expect(302);
    return callback.headers['location'] as string;
  }

  /** The ways the real owner proves the mailbox. Each ends signed in (or able to) and returns their user id. */
  const arrivals = {
    'an email code': async () => {
      const res = await post('/auth/email-code/verify', { email: VICTIM, code: await codeIn(VICTIM) });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('signed-in');
      return res.body.user.id as string;
    },
    Google: async () => {
      const agent = request.agent(t.server);
      expect(await throughGoogle(agent)).toBe('http://localhost:3000/');
      return (await agent.get('/api/v1/me').expect(200)).body.user.id as string;
    },
    // The round trip with Apple is tested in auth.apple.e2e; both end in this one method.
    Apple: async () =>
      (
        await t.app
          .get(AuthService)
          .signInWithGoogle({ sub: 'apple-victim', email: VICTIM, name: 'Victim' }, 'en', 'apple')
      ).id,
    'a password reset': async () => {
      await post('/auth/forgot-password', { email: VICTIM }).expect(202);
      const token = await linkIn(VICTIM, 'reset-password');
      const res = await post('/auth/reset-password', { token, password: 'victim horse' }).expect(200);
      return res.body.user.id as string;
    },
  };
  const ways = Object.entries(arrivals);

  it.each(ways)('B1, the full attack against %s: a waiting email change dies', async (_way, arrive) => {
    const { agent, userId } = await squat();
    await agent.post('/api/v1/me/email-change').send({ newEmail: ATTACKER, password: PASSWORD }).expect(200);
    const stolenLink = await linkIn(ATTACKER, 'confirm-email-change');

    expect(await arrive()).toBe(userId);

    const confirm = await post('/auth/confirm-email-change', { token: stolenLink });
    expect(confirm.status).toBe(410);
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).email).toBe(VICTIM);
    // The attacker's own mailbox opens nothing but a new account of their own.
    const code = await codeIn(ATTACKER);
    expect((await post('/auth/email-code/verify', { email: ATTACKER, code })).body.status).toBe('new');
    // And the old doors are shut: password, session, refresh token.
    await post('/auth/login', { email: VICTIM, password: PASSWORD }).expect(401);
    await agent.get('/api/v1/me').expect(401);
    await agent.post('/api/v1/auth/refresh').expect(401);
  });

  it.each(ways)('every open email link of the account dies with %s', async (_way, arrive) => {
    const { agent, userId } = await squat(); // leaves the confirmation link
    await agent.post('/api/v1/me/email-change').send({ newEmail: ATTACKER, password: PASSWORD }).expect(200);
    await post('/auth/forgot-password', { email: VICTIM }).expect(202);
    const reset = await linkIn(VICTIM, 'reset-password');
    const types = async () =>
      (await t.prisma.emailToken.findMany({ where: { userId, usedAt: null } })).map((r) => r.type).sort();
    expect(await types()).toEqual(['CHANGE_EMAIL', 'RESET_PASSWORD', 'VERIFY_EMAIL']);

    await arrive();

    expect(await types()).toEqual([]);
    await post('/auth/reset-password', { token: reset, password: 'attacker again' }).expect(410);
  });

  it.each(ways)('what the stranger proved about themselves goes with %s', async (_way, arrive) => {
    const { userId } = await squat();
    const now = t.clock.now();
    await t.prisma.user.update({
      where: { id: userId },
      data: {
        phone: '+37120000001',
        phoneVerifiedAt: now,
        identityVerifiedAt: now,
        stripeAccountId: 'acct_attacker',
        // Switched on before two-step sign-in asked for a confirmed email.
        totpSecret: 'sealed',
        totpEnabledAt: now,
        totpLastStep: 1,
      },
    });
    await t.prisma.phoneCode.create({
      data: { userId, phone: '+37120000002', codeHash: 'x', expiresAt: new Date(now.getTime() + DAY) },
    });
    await t.prisma.identityCheck.create({
      data: { userId, documentType: 'PASSPORT', consentAt: now, submittedAt: now },
    });

    expect(await arrive()).toBe(userId);

    expect(await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({
      phone: null,
      phoneVerifiedAt: null,
      identityVerifiedAt: null,
      stripeAccountId: null,
      totpSecret: null,
      totpEnabledAt: null,
      totpLastStep: null,
    });
    expect(await t.prisma.phoneCode.count({ where: { userId } })).toBe(0);
    expect(await t.prisma.identityCheck.count({ where: { userId, status: 'PENDING' } })).toBe(0);
  });

  it.each(ways)('the browser of the stranger is no known browser after %s', async (_way, arrive) => {
    const res = await post(
      '/auth/register',
      withIdentity({ email: VICTIM, password: PASSWORD, name: 'Somebody Else' }),
    ).expect(201);
    const device = `yoyo_dev=${cookieValue(res.headers['set-cookie'], 'yoyo_dev')}`;
    t.clock.advance(HOUR + MINUTE);
    await arrive();
    // Wrong passwords fill the hour of this email; a known browser would be counted apart (auth.device.e2e).
    const guess = () =>
      request(t.server)
        .post('/api/v1/auth/login')
        .set('Cookie', device)
        .send({ email: VICTIM, password: 'nope-nope' });
    for (let i = 0; i < 20; i++) {
      await guess().expect(401);
      t.clock.advance(MINUTE);
    }
    await guess().expect(429);
  });

  it.each([
    ['renewed its session in the same second', false],
    ['is renewing its session at that very moment', true],
  ])('nor when the stranger %s', async (_when, during) => {
    const agent = request.agent(t.server);
    const registered = await agent
      .post('/api/v1/auth/register')
      .send(withIdentity({ email: VICTIM, password: PASSWORD, name: 'Somebody Else' }))
      .expect(201);
    t.clock.advance(HOUR + MINUTE); // from here to the arrival the clock stands still
    const signedIn = await post('/auth/login', { email: VICTIM, password: PASSWORD }).expect(200);
    if (during) {
      const refresh = t.app.get(RefreshTokenService);
      const rotate = refresh.rotate.bind(refresh);
      vi.spyOn(refresh, 'rotate').mockImplementationOnce(async (...args) => {
        const rotated = await rotate(...args);
        await arrivals['an email code']();
        return rotated;
      });
    }
    const renewed = await agent.post('/api/v1/auth/refresh').expect(200);
    if (!during) await arrivals['an email code']();

    t.clock.advance(HOUR);
    const guess = (cookie?: string) => {
      const req = request(t.server).post('/api/v1/auth/login');
      return (cookie ? req.set('Cookie', `yoyo_dev=${cookie}`) : req).send({
        email: VICTIM,
        password: 'nope-nope',
      });
    };
    for (let i = 0; i < 20; i++) {
      await guess().expect(401);
      t.clock.advance(MINUTE);
    }
    const cookies = [registered, signedIn, renewed].map((r) =>
      cookieValue(r.headers['set-cookie'], 'yoyo_dev'),
    );
    const known = [];
    for (const cookie of cookies.filter((c) => c !== undefined))
      known.push((await guess(cookie)).status !== 429);
    expect(known).not.toContain(true);
  });

  it('a confirmed account keeps everything when it signs in with a code', async () => {
    const anna = await signedInClient(t, { email: VICTIM, password: PASSWORD, phoneVerified: true });
    await anna
      .post('/me/email-change')
      .send({ newEmail: 'anna.new@mail.lv', password: PASSWORD })
      .expect(200);
    const link = await linkIn('anna.new@mail.lv', 'confirm-email-change');
    const before = await t.prisma.user.findUniqueOrThrow({ where: { id: anna.user.id } });

    await arrivals['an email code']();

    expect(await t.prisma.user.findUniqueOrThrow({ where: { id: anna.user.id } })).toEqual(before);
    await anna.get('/me').expect(200);
    await post('/auth/confirm-email-change', { token: link }).expect(200);
  });

  describe('at the same moment', () => {
    /** The attacker's own request, still under way inside the database when the owner arrives. */
    async function whileArriving(during: (tx: Prisma.TransactionClient) => Promise<void>) {
      let started!: () => void;
      const running = new Promise<void>((resolve) => (started = resolve));
      const theirs = t.prisma.$transaction(async (tx) => {
        await during(tx);
        started();
        await new Promise((resolve) => setTimeout(resolve, 2500));
      });
      await running;
      return { theirs };
    }

    it('a session renewed while the account is taken back does not survive', async () => {
      const { userId } = await squat();
      const code = await codeIn(VICTIM);
      const old = await t.prisma.refreshToken.findFirstOrThrow({ where: { userId } });
      const token = `renewed-${randomUUID()}`;
      // What RefreshTokenService.rotate does, held open for a moment.
      const { theirs } = await whileArriving(async (db) => {
        await db.refreshToken.update({ where: { id: old.id }, data: { revokedAt: t.clock.now() } });
        await db.refreshToken.create({
          data: { userId, familyId: old.familyId, tokenHash: hashToken(token), expiresAt: old.expiresAt },
        });
      });
      await post('/auth/email-code/verify', { email: VICTIM, code }).expect(200);
      await theirs;
      await post('/auth/refresh', { refreshToken: token }).expect(401);
    });

    it('many renewals racing the take-over: no old session is left, and nobody gets an error', async () => {
      const { userId } = await squat();
      const { refreshToken } = await t.app
        .get(AuthService)
        .startSession(await t.prisma.user.findUniqueOrThrow({ where: { id: userId } }), {});
      const code = await codeIn(VICTIM);
      let token = refreshToken;
      let done = false;
      const attack = (async () => {
        while (!done) {
          const res = await post('/auth/refresh', { refreshToken: token });
          if (res.status !== 200) return res.status;
          token = res.body.refreshToken;
        }
        return (await post('/auth/refresh', { refreshToken: token })).status;
      })();
      const res = await post('/auth/email-code/verify', { email: VICTIM, code });
      done = true;
      expect(res.status).toBe(200);
      expect(await attack).toBe(401);
      expect(await t.prisma.refreshToken.count({ where: { userId, revokedAt: null } })).toBe(1); // the owner's
    });

    it('a sign-in whose password was dropped while it was being checked gets no session', async () => {
      const { userId } = await squat();
      const code = await codeIn(VICTIM);
      const passwords = t.app.get(PasswordService);
      const verify = passwords.verify.bind(passwords);
      vi.spyOn(passwords, 'verify').mockImplementationOnce(async (hash, plain) => {
        const right = await verify(hash, plain);
        await post('/auth/email-code/verify', { email: VICTIM, code }).expect(200);
        return right;
      });
      await post('/auth/login', { email: VICTIM, password: PASSWORD }).expect(401);
      expect(await t.prisma.refreshToken.count({ where: { userId, revokedAt: null } })).toBe(1);
    });

    it('a password change that was being checked does not put a new password on the account', async () => {
      const { agent, userId } = await squat();
      const code = await codeIn(VICTIM);
      const passwords = t.app.get(PasswordService);
      const verify = passwords.verify.bind(passwords);
      vi.spyOn(passwords, 'verify').mockImplementationOnce(async (hash, plain) => {
        const right = await verify(hash, plain);
        await post('/auth/email-code/verify', { email: VICTIM, code }).expect(200);
        return right;
      });
      await agent
        .post('/api/v1/me/password')
        .send({ currentPassword: PASSWORD, newPassword: 'attacker again' })
        .expect(401);
      expect((await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash).toBeNull();
      // The owner's session, opened meanwhile, goes on.
      expect(await t.prisma.refreshToken.count({ where: { userId, revokedAt: null } })).toBe(1);
    });

    it('an email change whose session ended while it was being checked sends no link', async () => {
      const { agent, userId } = await squat();
      const code = await codeIn(VICTIM);
      const passwords = t.app.get(PasswordService);
      const verify = passwords.verify.bind(passwords);
      vi.spyOn(passwords, 'verify').mockImplementationOnce(async (hash, plain) => {
        const right = await verify(hash, plain);
        await post('/auth/email-code/verify', { email: VICTIM, code }).expect(200);
        return right;
      });
      await agent
        .post('/api/v1/me/email-change')
        .send({ newEmail: ATTACKER, password: PASSWORD })
        .expect(401);
      expect(await t.prisma.emailToken.count({ where: { userId, usedAt: null } })).toBe(0);
      await t.mailSent();
      expect(t.mail.to(ATTACKER)).toHaveLength(0);
    });

    /** The owner arrives right after AuthGuard let the stranger's request through. */
    function arriveAfterTheGuard(code: string) {
      const refresh = t.app.get(RefreshTokenService);
      const isLive = refresh.isLive.bind(refresh);
      vi.spyOn(refresh, 'isLive').mockImplementationOnce(async (...args) => {
        const live = await isLive(...args);
        await post('/auth/email-code/verify', { email: VICTIM, code }).expect(200);
        return live;
      });
    }

    /** Sends `then` a few milliseconds after the next password is hashed: around the moment it is written. */
    function soonAfterHashing(ms: number, then: () => Promise<{ status: number }>) {
      const passwords = t.app.get(PasswordService);
      const hash = passwords.hash.bind(passwords);
      return new Promise<number>((resolve, reject) => {
        vi.spyOn(passwords, 'hash').mockImplementationOnce(async (plain) => {
          const hashed = await hash(plain);
          setTimeout(() => void then().then((res) => resolve(res.status), reject), ms);
          return hashed;
        });
      });
    }
    const sessionOf = async (res: { headers: Record<string, string> }) => {
      const at = cookieValue(res.headers['set-cookie'], 'yoyo_at');
      return (await request(t.server).get('/api/v1/me').set('Cookie', `yoyo_at=${at}`)).status;
    };

    it('sessions renewed without a break do not keep the owner out: a renewal sent later waits its turn', async () => {
      const { userId } = await squat();
      const stranger = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      const auth = t.app.get(AuthService);
      const [first, second] = [await auth.startSession(stranger, {}), await auth.startSession(stranger, {})];
      const code = await codeIn(VICTIM);
      const renew = ({ refreshToken }: { refreshToken: string }) =>
        post('/auth/refresh', { refreshToken }).then((res) => res.status);
      /** Until so many requests stand in the database, waiting for a row somebody else holds. */
      const waiting = async (requests: number) => {
        for (;;) {
          const [row] = await t.prisma.$queryRaw<{ count: bigint }[]>`
            SELECT count(DISTINCT pid) AS count FROM pg_locks WHERE NOT granted`;
          if (Number(row!.count) >= requests) return;
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      };
      // The first renewal stops halfway: the test holds the row of its token.
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      const holding = t.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT id FROM "RefreshToken" WHERE "tokenHash" = ${hashToken(first.refreshToken)} FOR UPDATE`;
        await released;
      });
      const renewal = renew(first);
      await waiting(1);
      const arrival = post('/auth/email-code/verify', { email: VICTIM, code }).then((res) => res.status);
      await waiting(2);
      const later = renew(second);
      await Promise.race([later, waiting(3)]);
      release();
      await holding;
      expect([await renewal, await arrival, await later]).toEqual([200, 200, 401]);
    });

    it('a take-over that fails halfway uses up neither the code nor the reset link', async () => {
      const { userId } = await squat();
      const fails = () =>
        vi.spyOn(t.prisma, '$transaction').mockRejectedValueOnce(new Error('the database took too long'));
      const code = await codeIn(VICTIM);
      fails();
      await post('/auth/email-code/verify', { email: VICTIM, code }).expect(500);
      expect((await post('/auth/email-code/verify', { email: VICTIM, code })).status).toBe(200);

      await post('/auth/forgot-password', { email: VICTIM }).expect(202);
      const body = { token: await linkIn(VICTIM, 'reset-password'), password: 'victim horse' };
      fails();
      await post('/auth/reset-password', body).expect(500);
      expect((await post('/auth/reset-password', body)).status).toBe(200);
      await post('/auth/reset-password', body).expect(410); // and still it works once
      expect((await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash).not.toBeNull();
    });

    it('a reset link from the old mailbox does nothing once the account moved to another email', async () => {
      const anna = await signedInClient(t, { email: VICTIM, password: PASSWORD, emailVerified: true });
      await anna
        .post('/me/email-change')
        .send({ newEmail: 'anna.new@mail.lv', password: PASSWORD })
        .expect(200);
      const move = await linkIn('anna.new@mail.lv', 'confirm-email-change');
      await post('/auth/forgot-password', { email: VICTIM }).expect(202);
      const reset = await linkIn(VICTIM, 'reset-password');
      const passwords = t.app.get(PasswordService);
      const hash = passwords.hash.bind(passwords);
      vi.spyOn(passwords, 'hash').mockImplementationOnce(async (plain) => {
        const hashed = await hash(plain);
        await post('/auth/confirm-email-change', { token: move }).expect(200);
        return hashed;
      });
      await post('/auth/reset-password', { token: reset, password: 'old mailbox horse' }).expect(410);
      await post('/auth/login', { email: 'anna.new@mail.lv', password: PASSWORD }).expect(200);
    });

    it('a password changed while the owner arrives leaves the stranger no session, whoever is first', async () => {
      for (let i = 0; i < 30; i++) {
        await resetAccounts(t.prisma);
        t.clock.advance(DAY + MINUTE);
        const { agent } = await squat();
        const code = await codeIn(VICTIM);
        const arrived = soonAfterHashing(i % 10, () =>
          post('/auth/email-code/verify', { email: VICTIM, code }).then((r) => r),
        );
        const change = await agent
          .post('/api/v1/me/password')
          .send({ currentPassword: PASSWORD, newPassword: 'attacker again' });
        expect(await arrived).toBe(200);
        expect([200, 401]).toContain(change.status);
        expect([i, await sessionOf(change)]).toEqual([i, 401]);
      }
    }, 120_000);

    it('a confirmed account: a thief who changes the password during the owner’s reset is out', async () => {
      for (let i = 0; i < 30; i++) {
        await resetAccounts(t.prisma);
        t.clock.advance(DAY + MINUTE);
        const thief = await signedInClient(t, { email: VICTIM, password: PASSWORD, emailVerified: true });
        await post('/auth/forgot-password', { email: VICTIM }).expect(202);
        const token = await linkIn(VICTIM, 'reset-password');
        // The reset hashes too: it starts early enough for both to write at about the same moment.
        const passwords = t.app.get(PasswordService);
        const verify = passwords.verify.bind(passwords);
        let reset!: Promise<number>;
        vi.spyOn(passwords, 'verify').mockImplementationOnce(async (hash, plain) => {
          const right = await verify(hash, plain);
          reset = post('/auth/reset-password', { token, password: 'annas new horse' }).then((r) => r.status);
          await new Promise((resolve) => setTimeout(resolve, i % 10));
          return right;
        });
        const change = await thief
          .post('/me/password')
          .send({ currentPassword: PASSWORD, newPassword: 'thief horse' });
        expect(await reset).toBe(200);
        expect([i, await sessionOf(change)]).toEqual([i, 401]);
        await post('/auth/login', { email: VICTIM, password: 'annas new horse' }).expect(200);
      }
    }, 120_000);

    it('a registration whose account is taken back before its first session starts gets none', async () => {
      const code = await codeIn(VICTIM);
      const refresh = t.app.get(RefreshTokenService);
      const issue = refresh.issue.bind(refresh);
      vi.spyOn(refresh, 'issue').mockImplementationOnce(async (...args) => {
        await post('/auth/email-code/verify', { email: VICTIM, code }).expect(200);
        return issue(...args);
      });
      const res = await post(
        '/auth/register',
        withIdentity({ email: VICTIM, password: PASSWORD, name: 'Somebody Else' }),
      );
      expect([res.status, res.body.error?.code]).toEqual([409, 'AUTH_EMAIL_TAKEN']);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(await t.prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(1); // the owner's
    });

    describe('a sign-in is not finished once the password was reset meanwhile', () => {
      beforeEach(async () => {
        await signedInClient(t, { email: VICTIM, password: PASSWORD, emailVerified: true });
        const refresh = t.app.get(RefreshTokenService);
        const issue = refresh.issue.bind(refresh);
        vi.spyOn(refresh, 'issue').mockImplementationOnce(async (...args) => {
          await arrivals['a password reset']();
          return issue(...args);
        });
      });
      afterEach(async () => {
        expect(await t.prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
      });

      it('with a code', async () => {
        const res = await post('/auth/email-code/verify', { email: VICTIM, code: await codeIn(VICTIM) });
        expect([res.status, res.body.error?.code]).toEqual([410, 'TOKEN_EXPIRED']);
      });

      it('with Google: back on the sign-in page', async () => {
        const agent = request.agent(t.server);
        expect(await throughGoogle(agent)).toBe('http://localhost:3000/login?oauthError=OAUTH_FAILED');
        await agent.get('/api/v1/me').expect(401);
      });
    });

    it('the account is not deleted under the owner, with the password or without', async () => {
      const { agent, userId } = await squat();
      const code = await codeIn(VICTIM);
      const passwords = t.app.get(PasswordService);
      const verify = passwords.verify.bind(passwords);
      vi.spyOn(passwords, 'verify').mockImplementationOnce(async (hash, plain) => {
        const right = await verify(hash, plain);
        await post('/auth/email-code/verify', { email: VICTIM, code }).expect(200);
        return right;
      });
      await agent.delete('/api/v1/me').send({ password: PASSWORD }).expect(401);
      const { deletedAt } = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(deletedAt).toBeNull();
    });

    it('nor when the password is already gone as the request gets to it', async () => {
      const { agent, userId } = await squat();
      arriveAfterTheGuard(await codeIn(VICTIM));
      await agent.delete('/api/v1/me').expect(401);
      const { deletedAt } = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(deletedAt).toBeNull();
    });

    it('an identity check still being uploaded does not land on the owner’s account', async () => {
      const images = await testImages();
      const { agent, userId } = await squat();
      arriveAfterTheGuard(await codeIn(VICTIM));
      await agent
        .post('/api/v1/me/identity')
        .field('documentType', 'PASSPORT')
        .field('consent', 'true')
        .attach('document', images.jpeg, 'document.jpg')
        .attach('selfie', images.jpeg, 'selfie.jpg')
        .expect(401);
      expect(await t.prisma.identityCheck.count({ where: { userId } })).toBe(0);
    });

    it('the stranger moved the account away just before: the owner starts afresh, not in their account', async () => {
      const { agent, userId } = await squat();
      await agent
        .post('/api/v1/me/email-change')
        .send({ newEmail: ATTACKER, password: PASSWORD })
        .expect(200);
      const link = await linkIn(ATTACKER, 'confirm-email-change');
      const code = await codeIn(VICTIM);
      const [confirmed, arrived] = await Promise.all([
        post('/auth/confirm-email-change', { token: link }),
        post('/auth/email-code/verify', { email: VICTIM, code }),
      ]);
      const { email } = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      if (email === VICTIM) {
        expect([confirmed.status, arrived.status]).toEqual([410, 200]);
      } else {
        // Their account left with them: this address has none any more.
        expect(confirmed.status).toBe(200);
        expect(arrived.body.status).not.toBe('signed-in');
        expect([200, 410]).toContain(arrived.status);
      }
    });
  });

  describe('two-step sign-in needs a confirmed email (L3)', () => {
    let stranger: Client;
    beforeEach(async () => {
      stranger = await signedInClient(t, { email: VICTIM, password: PASSWORD, emailVerified: false });
    });

    it('is refused before the address is confirmed, at both steps', async () => {
      const setup = await stranger.post('/me/two-factor/setup').expect(409);
      expect(setup.body.error).toMatchObject({
        code: 'ACTION_NOT_ALLOWED',
        details: { why: 'EMAIL_NOT_CONFIRMED' },
      });
      // A secret from before the rule cannot be switched on either.
      await t.prisma.user.update({ where: { id: stranger.user.id }, data: { totpSecret: 'sealed' } });
      const enable = await stranger.post('/me/two-factor/enable').send({ code: '123456' }).expect(409);
      expect(enable.body.error.details.why).toBe('EMAIL_NOT_CONFIRMED');
    });
  });
});
