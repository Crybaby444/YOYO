import { describe, expect, it } from 'vitest';
import { isImmersive } from './immersive';

describe('isImmersive', () => {
  it('is the admin panel in every language, and nothing else (What is Yoyo is part of the home since T-112)', () => {
    for (const p of ['/admin', '/admin/users', '/lv/admin/identity']) expect(isImmersive(p)).toBe(true);
    for (const p of [
      '/',
      '/lv',
      '/faq',
      '/what-is-yoyo',
      '/lv/what-is-yoyo',
      '/what-is-yoyo-not',
      '/c/what-is-yoyo',
      '/administrator',
      '/c/admin',
    ])
      expect(isImmersive(p)).toBe(false);
  });

  it('is the sign-in and sign-up screens with their own minimal bar (T-117), not the other account pages', () => {
    for (const p of [
      '/login',
      '/lv/login',
      '/register',
      '/ru/register',
      '/login/password',
      '/lv/register/password',
    ])
      expect(isImmersive(p)).toBe(true);
    for (const p of [
      '/forgot-password',
      '/reset-password',
      '/verify-email',
      '/login-help',
      '/c/login',
      '/settings',
    ])
      expect(isImmersive(p)).toBe(false);
  });
});
