import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { totpAt } from '../src/auth/totp';
import en from '../src/mail/i18n/en.json';
import lv from '../src/mail/i18n/lv.json';
import ru from '../src/mail/i18n/ru.json';
import { resetAccounts } from './support/db';
import { signedInClient } from './support/listings';
import { cookieLine, createTestApp, type TestApp } from './support/test-app';
import { seedUser } from './support/users';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Sign-in and sign-up with a 6-digit email code: one flow for new and existing people. The code is
 * random, kept hashed, works once for 10 minutes and for 5 tries; a new one kills the old one; nobody learns
 * from the answers whether an account exists.
 */
describe('email code sign-in', () => {
  let t: TestApp;
  const ask = (body: object) => request(t.server).post('/api/v1/auth/email-code').send(body);
  const verify = (body: object) => request(t.server).post('/api/v1/auth/email-code/verify').send(body);
  const finish = (body: object) => request(t.server).post('/api/v1/auth/email-code/register').send(body);

  /** The 6-digit code in the last email to `address`. */
  async function codeFor(address: string): Promise<string> {
    await t.mailSent();
    const mail = t.mail.to(address).at(-1);
    if (!mail) throw new Error(`no mail to ${address}`);
    const match = /\b(\d{6})\b/.exec(mail.text);
    if (!match) throw new Error(`no code in: ${mail.text}`);
    return match[1]!;
  }

  const other = (code: string) => (code === '000000' ? '111111' : '000000');

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetAccounts(t.prisma);
    await t.prisma.emailCode.deleteMany();
    t.mail.sent.length = 0;
    // A fresh day for every test, so the send limits only bite where a test means them to.
    t.clock.advance(24 * HOUR + MINUTE);
  });

  afterAll(async () => {
    await t.close();
  });

  it('answers 202 for a new and for an existing address alike, and emails both a code', async () => {
    await seedUser(t, { email: 'anna@mail.lv' });

    const known = await ask({ email: 'Anna@Mail.LV ' });
    const unknown = await ask({ email: 'new@mail.lv' });

    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(known.body).toEqual(unknown.body);
    expect(Object.keys(known.headers).sort()).toEqual(Object.keys(unknown.headers).sort());
    expect(await codeFor('anna@mail.lv')).toMatch(/^\d{6}$/);
    expect(await codeFor('new@mail.lv')).toMatch(/^\d{6}$/);
  });

  it('keeps only a keyed hash of the code, never the code itself', async () => {
    await ask({ email: 'new@mail.lv' }).expect(202);
    const code = await codeFor('new@mail.lv');
    const row = await t.prisma.emailCode.findFirstOrThrow({ where: { email: 'new@mail.lv' } });
    expect(JSON.stringify(row)).not.toContain(code);
    expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.expiresAt.getTime() - t.clock.now().getTime()).toBe(10 * MINUTE);
  });

  it('writes the email in the page’s language with the code in the subject', async () => {
    for (const [locale, texts] of [
      ['en', en],
      ['lv', lv],
      ['ru', ru],
    ] as const) {
      const address = `${locale}@mail.lv`;
      await ask({ email: address, locale }).expect(202);
      const code = await codeFor(address);
      const mail = t.mail.to(address)[0]!;
      expect(mail.template).toBe('sign-in-code');
      expect(mail.subject).toBe(texts.signInCode.subject.replace('{code}', code));
      expect(mail.html).toContain(code);
    }
  });

  it('signs an existing account in with the right code, once, and confirms its email', async () => {
    const { user } = await seedUser(t, { email: 'anna@mail.lv', emailVerified: false });
    await ask({ email: 'anna@mail.lv' }).expect(202);
    const code = await codeFor('anna@mail.lv');

    const res = await verify({ email: 'anna@mail.lv', code });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'signed-in', user: expect.objectContaining({ id: user.id }) });
    expect(res.body.user.emailVerified).toBe(true);
    expect(cookieLine(res.headers['set-cookie'], 'yoyo_at')).toMatch(/HttpOnly/);
    expect(cookieLine(res.headers['set-cookie'], 'yoyo_rt')).toMatch(/Path=\/api\/v1\/auth;/);

    const again = await verify({ email: 'anna@mail.lv', code });
    expect(again.status).toBe(410);
    expect(again.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('gives a new address a ticket, and the ticket creates a confirmed account without a password', async () => {
    await ask({ email: 'new@mail.lv', locale: 'lv' }).expect(202);
    const code = await codeFor('new@mail.lv');

    const checked = await verify({ email: 'new@mail.lv', code });
    expect(checked.status).toBe(200);
    expect(checked.body).toEqual({
      status: 'new',
      ticket: expect.any(String),
      expiresAt: expect.any(String),
    });
    expect(checked.headers['set-cookie']).toBeUndefined();
    expect(await t.prisma.user.count()).toBe(0);

    const created = await finish({
      ticket: checked.body.ticket,
      name: '  Anna   Ozola ',
      adult: true,
      dataConsent: true,
      locale: 'lv',
    });
    expect(created.status).toBe(201);
    expect(created.body.user).toMatchObject({
      email: 'new@mail.lv',
      name: 'Anna Ozola',
      emailVerified: true,
      hasPassword: false,
      adultConfirmed: true,
      dataConsent: true,
      locale: 'lv',
      identityVerified: false,
    });
    expect(created.body.user.username).toMatch(/^[a-z0-9._]+$/);
    expect(cookieLine(created.headers['set-cookie'], 'yoyo_at')).toMatch(/HttpOnly/);

    // The ticket works once.
    const twice = await finish({
      ticket: checked.body.ticket,
      name: 'Eve Ozola',
      adult: true,
      dataConsent: true,
    });
    expect(twice.status).toBe(410);
    expect(await t.prisma.user.count()).toBe(1);
  });

  it('needs the full name and both ticks to create the account', async () => {
    await ask({ email: 'new@mail.lv' }).expect(202);
    const { ticket } = (await verify({ email: 'new@mail.lv', code: await codeFor('new@mail.lv') })).body;
    const res = await finish({ ticket, name: 'Anna', adult: false });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['adult', 'dataConsent', 'name']);
    expect(await t.prisma.user.count()).toBe(0);
  });

  it('lets a ticket expire after 30 minutes, and refuses one that was never given', async () => {
    await ask({ email: 'new@mail.lv' }).expect(202);
    const { ticket } = (await verify({ email: 'new@mail.lv', code: await codeFor('new@mail.lv') })).body;
    t.clock.advance(30 * MINUTE + 1);
    const late = await finish({ ticket, name: 'Anna Ozola', adult: true, dataConsent: true });
    expect(late.status).toBe(410);
    expect(late.body.error.code).toBe('TOKEN_EXPIRED');
    const made = await finish({ ticket: 'x'.repeat(43), name: 'Anna Ozola', adult: true, dataConsent: true });
    expect(made.status).toBe(410);
    expect(await t.prisma.user.count()).toBe(0);
  });

  it('refuses a ticket when the address got an account meanwhile (another tab, Google)', async () => {
    await ask({ email: 'new@mail.lv' }).expect(202);
    const { ticket } = (await verify({ email: 'new@mail.lv', code: await codeFor('new@mail.lv') })).body;
    await seedUser(t, { email: 'new@mail.lv' });
    const res = await finish({ ticket, name: 'Anna Ozola', adult: true, dataConsent: true });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('AUTH_EMAIL_TAKEN');
  });

  it('lets the code expire after 10 minutes', async () => {
    await seedUser(t, { email: 'anna@mail.lv' });
    await ask({ email: 'anna@mail.lv' }).expect(202);
    const code = await codeFor('anna@mail.lv');
    t.clock.advance(10 * MINUTE + 1);
    const res = await verify({ email: 'anna@mail.lv', code });
    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('kills the code after 5 wrong tries: even the right code is refused then', async () => {
    await seedUser(t, { email: 'anna@mail.lv' });
    await ask({ email: 'anna@mail.lv' }).expect(202);
    const code = await codeFor('anna@mail.lv');

    for (let i = 1; i <= 4; i++) {
      const wrong = await verify({ email: 'anna@mail.lv', code: other(code) });
      expect(wrong.status).toBe(400);
      expect(wrong.body.error).toMatchObject({ code: 'AUTH_CODE_INVALID', details: { attemptsLeft: 5 - i } });
    }
    const fifth = await verify({ email: 'anna@mail.lv', code: other(code) });
    expect(fifth.status).toBe(410);
    expect(fifth.body.error.code).toBe('TOKEN_EXPIRED');

    const right = await verify({ email: 'anna@mail.lv', code });
    expect(right.status).toBe(410);
    expect(right.headers['set-cookie']).toBeUndefined();
  });

  it('answers a wrong code the same way for a new and for an existing address', async () => {
    await seedUser(t, { email: 'anna@mail.lv' });
    await ask({ email: 'anna@mail.lv' }).expect(202);
    await ask({ email: 'new@mail.lv' }).expect(202);
    const a = await verify({ email: 'anna@mail.lv', code: other(await codeFor('anna@mail.lv')) });
    const b = await verify({ email: 'new@mail.lv', code: other(await codeFor('new@mail.lv')) });
    expect(a.status).toBe(b.status);
    expect(a.body).toEqual(b.body);
    // And an address that never asked for a code: the same answer as a used-up code.
    const none = await verify({ email: 'nobody@mail.lv', code: '123456' });
    expect(none.status).toBe(410);
    expect(none.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('kills the old code when a new one is sent', async () => {
    await seedUser(t, { email: 'anna@mail.lv' });
    await ask({ email: 'anna@mail.lv' }).expect(202);
    const first = await codeFor('anna@mail.lv');
    t.clock.advance(MINUTE + 1);
    await ask({ email: 'anna@mail.lv' }).expect(202);
    const second = await codeFor('anna@mail.lv');

    if (first !== second) {
      const old = await verify({ email: 'anna@mail.lv', code: first });
      expect(old.status).toBe(400);
    }
    await verify({ email: 'anna@mail.lv', code: second }).expect(200);
    expect(await t.prisma.emailCode.count({ where: { email: 'anna@mail.lv', consumedAt: null } })).toBe(0);
  });

  it('sends at most one code a minute and five an hour per address, with the same answer for any address', async () => {
    await seedUser(t, { email: 'anna@mail.lv' });
    for (const email of ['anna@mail.lv', 'new@mail.lv']) {
      await ask({ email }).expect(202);
      const soon = await ask({ email });
      expect(soon.status).toBe(429);
      expect(Number(soon.headers['retry-after'])).toBeGreaterThan(0);
      for (let i = 0; i < 4; i++) {
        t.clock.advance(MINUTE + 1);
        await ask({ email }).expect(202);
      }
      t.clock.advance(MINUTE + 1);
      const sixth = await ask({ email });
      expect(sixth.status).toBe(429);
    }
    await t.mailSent();
    expect(t.mail.to('anna@mail.lv')).toHaveLength(5);
    expect(t.mail.to('new@mail.lv')).toHaveLength(5);
  });

  it('sends at most 20 codes an hour from one network address, whatever the email', async () => {
    for (let i = 0; i < 20; i++) await ask({ email: `p${i}@mail.lv` }).expect(202);
    const res = await ask({ email: 'p20@mail.lv' });
    expect(res.status).toBe(429);
  });

  it('caps code guesses from one network address across many emails', async () => {
    for (let i = 0; i < 30; i++) {
      const res = await verify({ email: `g${i}@mail.lv`, code: '123456' });
      expect(res.status).toBe(410);
    }
    expect((await verify({ email: 'g30@mail.lv', code: '123456' })).status).toBe(429);
  });

  it('asks an account with two-step sign-in for the app code too, and signs in with both', async () => {
    const ada = await signedInClient(t, { name: 'Ada Lovelace', email: 'ada@mail.lv' });
    const { secret } = (await ada.post('/me/two-factor/setup').expect(200)).body;
    const nowCode = () => totpAt(secret, Math.floor(t.clock.now().getTime() / 1000));
    await ada.post('/me/two-factor/enable').send({ code: nowCode() }).expect(200);
    t.clock.advance(30_000);

    await ask({ email: 'ada@mail.lv' }).expect(202);
    const code = await codeFor('ada@mail.lv');
    const first = await verify({ email: 'ada@mail.lv', code });
    expect(first.status).toBe(401);
    expect(first.body.error.code).toBe('AUTH_CODE_REQUIRED');
    expect(first.headers['set-cookie']).toBeUndefined();

    const wrongApp = await verify({ email: 'ada@mail.lv', code, totp: other(nowCode()) });
    expect(wrongApp.status).toBe(401);
    expect(wrongApp.body.error.code).toBe('AUTH_CODE_INVALID');

    const ok = await verify({ email: 'ada@mail.lv', code, totp: nowCode() });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('signed-in');
  });

  it('keeps a blocked account out, but only once the code was right', async () => {
    await seedUser(t, { email: 'anna@mail.lv' });
    await t.prisma.user.update({ where: { email: 'anna@mail.lv' }, data: { blockedAt: t.clock.now() } });
    await ask({ email: 'anna@mail.lv' }).expect(202);
    const wrong = await verify({ email: 'anna@mail.lv', code: other(await codeFor('anna@mail.lv')) });
    expect(wrong.status).toBe(400);
    const right = await verify({ email: 'anna@mail.lv', code: await codeFor('anna@mail.lv') });
    expect(right.status).toBe(403);
    expect(right.body.error.code).toBe('AUTH_BLOCKED');
  });

  it('names invalid input', async () => {
    const res = await verify({ email: 'nope', code: '12a' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['code', 'email']);
    expect((await ask({ email: 'nope' })).status).toBe(400);
  });
});
