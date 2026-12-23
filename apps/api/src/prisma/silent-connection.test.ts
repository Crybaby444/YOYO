import 'reflect-metadata';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startDbProxy, type DbProxy } from '../../test/support/db-proxy';
import { PrismaService } from './prisma.service';

vi.setConfig({ testTimeout: 30_000 });

const LIMIT = 1000;
const directUrl = process.env['DATABASE_URL']!;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let proxy: DbProxy;
/** The service under test, through the proxy. */
let prisma: PrismaService;
/** A second one straight to the database, to see what was really saved. */
let direct: PrismaService;

const setting = (name: string) => ({ data: { key: `test.silent.${name}`, value: 1 } });
const saved = async () =>
  (
    await direct.setting.findMany({ where: { key: { startsWith: 'test.silent.' } }, orderBy: { key: 'asc' } })
  ).map(({ key }) => key.replace('test.silent.', ''));

beforeEach(async () => {
  proxy = await startDbProxy(directUrl);
  prisma = new PrismaService({ DATABASE_URL: proxy.url, DB_QUERY_TIMEOUT_MS: LIMIT });
  direct = new PrismaService({ DATABASE_URL: directUrl });
  await direct.setting.deleteMany({ where: { key: { startsWith: 'test.silent.' } } });
});

afterEach(async () => {
  await proxy.close();
  await direct.setting.deleteMany({ where: { key: { startsWith: 'test.silent.' } } });
  await prisma.$disconnect();
  await direct.$disconnect();
});

describe('PrismaService on a connection that goes silent', () => {
  it('gives a query up at the limit; the next one gets a new connection', async () => {
    await prisma.$queryRaw`SELECT 1`;
    proxy.silence();
    const started = Date.now();
    await expect(prisma.setting.findMany()).rejects.toMatchObject({ code: 'P1008' });
    expect(Date.now() - started).toBeLessThan(LIMIT * 3);
    await expect(prisma.$queryRaw`SELECT 1 AS one`).resolves.toEqual([{ one: 1 }]);
  });

  it('recovers when every pooled connection went silent at once', async () => {
    const ten = () =>
      Promise.allSettled(Array.from({ length: 10 }, () => prisma.$queryRaw`SELECT pg_sleep(0.1)::text`));
    await ten();
    expect(proxy.open()).toBe(10);
    proxy.silence();
    expect((await ten()).map((r) => r.status)).toEqual(Array(10).fill('rejected'));
    expect((await ten()).map((r) => r.status)).toEqual(Array(10).fill('fulfilled'));
  });

  it('ends a transaction, saves none of it, and the next transaction works', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.setting.create(setting('half'));
        proxy.silence();
        await tx.setting.create(setting('other-half'));
      }),
    ).rejects.toMatchObject({ code: 'P1008' });
    await prisma.$transaction((tx) => tx.setting.create(setting('next')));
    proxy.resume(); // the lost packets arrive after all
    await sleep(200);
    expect(await saved()).toEqual(['next']);
  });

  it('never hands on the open transaction of a statement that was only slow', async () => {
    await expect(
      prisma.$transaction(
        async (tx) => {
          await tx.setting.create(setting('half'));
          await tx.$queryRaw`SELECT pg_sleep(${(LIMIT * 4) / 1000})::text`;
        },
        { timeout: 20_000 },
      ),
    ).rejects.toMatchObject({ code: 'P2010' }); // the same, as Prisma words it for raw SQL
    await sleep(LIMIT * 5); // the statement has ended by now, on a connection nobody may use again
    await prisma.setting.create(setting('alone'));
    await prisma.$transaction((tx) => tx.setting.create(setting('next')));
    expect(await saved()).toEqual(['alone', 'next']);
  });

  it('waits for COMMIT past the limit: the limit never reports a saved transaction as failed', async () => {
    const done = prisma.$transaction(async (tx) => {
      await tx.setting.create(setting('paid'));
      proxy.muteAnswers();
    });
    let settled = false;
    void done.then(
      () => (settled = true),
      () => (settled = true),
    );
    await sleep(LIMIT * 3);
    expect(await saved()).toEqual(['paid']);
    expect(settled).toBe(false);
    proxy.resume();
    await expect(done).resolves.toBeUndefined();
  });

  it('leaves a slow query under the limit alone', async () => {
    await expect(prisma.$queryRaw`SELECT pg_sleep(0.3)::text AS slept`).resolves.toEqual([{ slept: '' }]);
  });
});

describe('PrismaService after the database went to sleep', () => {
  /** What Neon does when it suspends: every session gets 57P01 and its connection is closed. */
  const suspend = async () => {
    await direct.$queryRaw`
      SELECT pg_terminate_backend(pid)::text FROM pg_stat_activity
      WHERE datname = current_database() AND application_name = 'silent-test'`;
    await sleep(100);
  };

  beforeEach(async () => {
    const url = new URL(proxy.url);
    url.searchParams.set('application_name', 'silent-test');
    await prisma.$disconnect();
    prisma = new PrismaService({ DATABASE_URL: url.href, DB_QUERY_TIMEOUT_MS: LIMIT });
    await Promise.all(Array.from({ length: 5 }, () => prisma.$queryRaw`SELECT pg_sleep(0.1)::text`));
    expect(proxy.open()).toBe(5);
  });

  it('drops the closed connections, so the first request is answered', async () => {
    await suspend();
    expect(proxy.open()).toBe(0);
    await expect(prisma.$queryRaw`SELECT 1 AS one`).resolves.toEqual([{ one: 1 }]);
  });

  it('starts a transaction as its first request too', async () => {
    await suspend();
    await prisma.$transaction((tx) => tx.setting.create(setting('first')));
    expect(await saved()).toEqual(['first']);
  });
});
