import { describe, expect, it } from 'vitest';
import { pageRedirects } from './page-redirects';

describe('pageRedirects', () => {
  it('sends /what-is-yoyo of every language to that language’s home, for good (T-112)', () => {
    expect(pageRedirects()).toEqual(
      expect.arrayContaining([
        { source: '/what-is-yoyo', destination: '/', permanent: true },
        { source: '/en/what-is-yoyo', destination: '/', permanent: true },
        { source: '/:locale(lv|ru)/what-is-yoyo', destination: '/:locale', permanent: true },
      ]),
    );
  });

  it('sends /register of every language to the one sign-in flow at /login, for good (T-123); the query goes along', () => {
    expect(pageRedirects()).toEqual(
      expect.arrayContaining([
        { source: '/register', destination: '/login', permanent: true },
        { source: '/en/register', destination: '/login', permanent: true },
        { source: '/:locale(lv|ru)/register', destination: '/:locale/login', permanent: true },
      ]),
    );
    // The password sign-up keeps its own address.
    expect(pageRedirects().some((r) => r.source.endsWith('/register/password'))).toBe(false);
    expect(pageRedirects()).toHaveLength(6);
  });
});
