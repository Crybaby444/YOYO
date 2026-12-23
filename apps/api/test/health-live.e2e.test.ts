import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { createTestApp } from './support/test-app';

/** The whole app with a database that is not there: nothing global (middleware, guards) may ask it either. */
it('GET /health/live answers 200 with the database down; /health still says 503', async () => {
  const t = await createTestApp();
  try {
    const query = vi.spyOn(t.prisma, '$queryRaw').mockRejectedValue(new Error('database away'));
    for (let i = 0; i < 30; i++) {
      const res = await request(t.server).get('/api/v1/health/live');
      expect(res.status).toBe(200); // never rate limited
      expect(res.body).toEqual({ status: 'ok' });
    }
    expect(query).not.toHaveBeenCalled();
    await request(t.server).get('/api/v1/health').expect(503);
    expect(query).toHaveBeenCalledTimes(1);
  } finally {
    vi.restoreAllMocks();
    await t.close();
  }
});
