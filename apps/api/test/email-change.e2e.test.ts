import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { totpAt } from '../src/auth/totp';
import { resetAccounts } from './support/db';
import { signedInClient, type Client } from './support/listings';
import { createTestApp, type TestApp } from './support/test-app';
import { seedUser } from './support/users';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OLD = 'anna@mail.lv';
const NEW = 'anna.new@mail.lv';
const PASSWORD = 'correct horse';

/** The email changes only once the link sent to the new address is opened. */
describe('changing the email', () => {
  let t: TestApp;
  let anna: Client;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetAccounts(t.prisma);
    t.mail.sent.length = 0;
    t.clock.advance(DAY + MINUTE); // past every limit of the test before
    anna = await signedInClient(t, { name: 'Anna', email: OLD });
  });

  afterAll(async () => {
    await t.close();
  });

  const ask = (c: Client, body: object = {}) =>
    c.post('/me/email-change').send({ newEmail: NEW, password: PASSWORD, ...body });
  const confirm = (token: string) =>
    request(t.server).post('/api/v1/auth/confirm-email-change').send({ token });
  const login = (email: string, password = PASSWORD) =>
    request(t.server).post('/api/v1/auth/login').send({ email, password });
  const emailNow = async () => (await t.prisma.user.findUniqueOrThrow({ where: { id: anna.user.id } })).email;

  async function mailTo(address: string, template: string) {
    await t.mailSent();
    const found = t.mail.sent.filter((m) => m.to === address && m.template === template);
    return found;
  }
  async function newestToken(address = NEW): Promise<string> {
    const mail = (await mailTo(address, 'confirm-email-change')).at(-1)!;
    const link = /https?:\/\/\S+\/confirm-email-change\?token=([^\s"&]+)/.exec(mail.text)!;
    return decodeURIComponent(link[1]!);
  }

  it('sends the link to the new address and a notice to the old one, and changes nothing yet', async () => {
    const res = await ask(anna, { newEmail: '  Anna.New@Mail.LV ' }).expect(200);
    expect(res.body.pending.email).toBe(NEW);
    expect(new Date(res.body.pending.expiresAt).getTime()).toBe(t.clock.now().getTime() + DAY);
    expect((await anna.get('/me/email-change').expect(200)).body).toEqual(res.body);

    expect(await mailTo(NEW, 'confirm-email-change')).toHaveLength(1);
    const notices = await mailTo(OLD, 'email-change-notice');
    expect(notices).toHaveLength(1);
    expect(notices[0]!.text).toContain(NEW);
    // The old mailbox must not be able to finish (or see) the change itself.
    expect(notices[0]!.html).not.toContain('token=');

    expect(await emailNow()).toBe(OLD);
    await login(OLD).expect(200);
    await login(NEW).expect(401);
  });

  it('changes the email when the link is opened: this device stays in, the others are signed out', async () => {
    const other = (await login(OLD).expect(200)).headers['set-cookie'];
    await t.prisma.user.update({ where: { id: anna.user.id }, data: { emailVerifiedAt: null } });
    await ask(anna).expect(200);

    // Opened without any session, as from a phone's mail app; only the address comes back.
    expect((await confirm(await newestToken()).expect(200)).body).toEqual({ email: NEW });

    const me = (await anna.get('/me').expect(200)).body.user;
    expect(me).toMatchObject({ email: NEW, emailVerified: true });
    await request(t.server).get('/api/v1/me').set('Cookie', other!).expect(401);
    expect((await anna.get('/me/email-change').expect(200)).body).toEqual({ pending: null });
    await login(NEW).expect(200);
    await login(OLD).expect(401);
  });

  it('a link works once, not after 24 hours, and not when made up or meant for something else', async () => {
    await ask(anna).expect(200);
    const token = await newestToken();
    expect((await confirm(`${token}x`).expect(400)).body.error.fields).toHaveProperty('token');
    await request(t.server).post('/api/v1/auth/verify-email').send({ token }).expect(400);
    await confirm(token).expect(200);
    expect((await confirm(token).expect(410)).body.error.code).toBe('TOKEN_USED');

    await ask(anna, { newEmail: 'third@mail.lv' }).expect(200);
    const late = await newestToken('third@mail.lv');
    t.clock.advance(DAY);
    expect((await confirm(late).expect(410)).body.error.code).toBe('TOKEN_EXPIRED');
    expect(await emailNow()).toBe(NEW);
  });

  it('two opens at the same moment: one wins', async () => {
    await ask(anna).expect(200);
    const token = await newestToken();
    const statuses = (await Promise.all([confirm(token), confirm(token)])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 410]);
  });

  it('needs the current password', async () => {
    const wrong = await ask(anna, { password: 'nope' }).expect(401);
    expect(wrong.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');
    await anna.post('/me/email-change').send({ newEmail: NEW }).expect(400);
    await t.mailSent();
    expect(t.mail.sent).toHaveLength(0);
  });

  it('needs the code too when two-step sign-in is on; a taken address does not use the code up', async () => {
    const codeNow = (secret: string) => totpAt(secret, Math.floor(t.clock.now().getTime() / 1000));
    const { secret } = (await anna.post('/me/two-factor/setup').expect(200)).body;
    await anna
      .post('/me/two-factor/enable')
      .send({ code: codeNow(secret) })
      .expect(200);
    t.clock.advance(30_000);

    expect((await ask(anna).expect(401)).body.error.code).toBe('AUTH_CODE_REQUIRED');
    const code = codeNow(secret);
    const wrong = code === '000000' ? '111111' : '000000';
    expect((await ask(anna, { code: wrong }).expect(401)).body.error.code).toBe('AUTH_CODE_INVALID');
    const { email: taken } = await seedUser(t);
    await ask(anna, { newEmail: taken, code }).expect(400);
    await ask(anna, { code }).expect(200);
  });

  it('an account without a password has to set one first', async () => {
    const google = await signedInClient(t, { password: null });
    const res = await ask(google).expect(409);
    expect(res.body.error).toMatchObject({ code: 'ACTION_NOT_ALLOWED', details: { why: 'NO_PASSWORD' } });
  });

  it('says the same about a taken address and your own, and writes to nobody', async () => {
    const { email: taken } = await seedUser(t);
    const other = await ask(anna, { newEmail: taken }).expect(400);
    const own = await ask(anna, { newEmail: OLD }).expect(400);
    expect(other.body).toEqual(own.body);
    expect(other.body.error.fields).toHaveProperty('newEmail');
    expect(JSON.stringify(other.body)).not.toMatch(/taken|exist|registered/i);
    await t.mailSent();
    expect(t.mail.sent).toHaveLength(0);
  });

  it('the address got an account while the link was waiting: nothing changes', async () => {
    await ask(anna).expect(200);
    await seedUser(t, { email: NEW });
    expect((await confirm(await newestToken()).expect(409)).body.error.code).toBe('AUTH_EMAIL_TAKEN');
    expect(await emailNow()).toBe(OLD);
    await anna.get('/me').expect(200);
  });

  it('cancel kills every link; a new request replaces the one before', async () => {
    await ask(anna).expect(200);
    const first = await newestToken();
    await ask(anna, { newEmail: 'third@mail.lv' }).expect(200);
    await confirm(first).expect(410);

    const second = await newestToken('third@mail.lv');
    await anna.delete('/me/email-change').expect(204);
    await anna.delete('/me/email-change').expect(204);
    expect((await anna.get('/me/email-change').expect(200)).body).toEqual({ pending: null });
    await confirm(second).expect(410);
    expect(await emailNow()).toBe(OLD);
  });

  it('resend mails the new address again, once a minute and 5 a day, with no second notice', async () => {
    await anna.post('/me/email-change/resend').expect(404);
    await ask(anna).expect(200);
    const first = await newestToken();
    await anna.post('/me/email-change/resend').expect(200);
    const limited = await anna.post('/me/email-change/resend').expect(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(await mailTo(NEW, 'confirm-email-change')).toHaveLength(2);
    expect(await mailTo(OLD, 'email-change-notice')).toHaveLength(1);

    for (let sent = 2; sent < 5; sent += 1) {
      t.clock.advance(MINUTE + 1);
      await anna.post('/me/email-change/resend').expect(200);
    }
    t.clock.advance(MINUTE + 1);
    await anna.post('/me/email-change/resend').expect(429);

    await confirm(first).expect(200); // the first email is as good as the last
    await confirm(await newestToken()).expect(410);
  });

  it('links mailed to the old address stop working once the email changed', async () => {
    await request(t.server).post('/api/v1/auth/forgot-password').send({ email: OLD }).expect(202);
    const reset = /token=([^\s"&]+)/.exec((await mailTo(OLD, 'reset-password'))[0]!.text)![1]!;
    await ask(anna).expect(200);
    await confirm(await newestToken()).expect(200);
    await request(t.server)
      .post('/api/v1/auth/reset-password')
      .send({ token: decodeURIComponent(reset), password: 'a brand new one' })
      .expect(410);
  });

  it('a new password, changed or reset, stops a change somebody else may have asked for', async () => {
    await ask(anna).expect(200);
    const first = await newestToken();
    await anna
      .post('/me/password')
      .send({ currentPassword: PASSWORD, newPassword: 'another horse' })
      .expect(200);
    await confirm(first).expect(410);

    const eve = await signedInClient(t, { email: 'eve@mail.lv' });
    await ask(eve, { newEmail: 'eve.new@mail.lv' }).expect(200);
    const second = await newestToken('eve.new@mail.lv');
    await request(t.server).post('/api/v1/auth/forgot-password').send({ email: 'eve@mail.lv' }).expect(202);
    const reset = /token=([^\s"&]+)/.exec((await mailTo('eve@mail.lv', 'reset-password'))[0]!.text)![1]!;
    await request(t.server)
      .post('/api/v1/auth/reset-password')
      .send({ token: decodeURIComponent(reset), password: 'a brand new one' })
      .expect(200);
    await confirm(second).expect(410);
  });

  it('a blocked account cannot finish a change', async () => {
    await ask(anna).expect(200);
    const token = await newestToken();
    await t.prisma.user.update({ where: { id: anna.user.id }, data: { blockedAt: t.clock.now() } });
    expect((await confirm(token).expect(403)).body.error.code).toBe('AUTH_BLOCKED');
    expect(await emailNow()).toBe(OLD);
  });
});
