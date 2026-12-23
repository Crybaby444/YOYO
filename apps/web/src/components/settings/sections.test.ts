import { describe, expect, it } from 'vitest';
import {
  completeProfileHref,
  oldAnchorTarget,
  publicNameOf,
  sectionsFor,
  SETTINGS_SECTIONS,
} from './sections';

describe('settings sections', () => {
  it('are Profile, Account, Security, Notifications', () => {
    expect(SETTINGS_SECTIONS.map((s) => s.href)).toEqual([
      '/settings/profile',
      '/settings/account',
      '/settings/security',
      '/settings/notifications',
    ]);
    expect(sectionsFor({ role: 'USER' })).toHaveLength(4);
    expect(sectionsFor({ role: 'ADMIN' }).map((s) => s.key)).toEqual(['security']);
  });

  it('send an unfinished profile to where the missing part is given', () => {
    const done = { username: 'anna', adultConfirmed: true, dataConsent: true };
    expect(completeProfileHref({ ...done, username: null })).toBe('/settings/profile');
    expect(completeProfileHref({ ...done, adultConfirmed: false })).toBe('/settings/account#consents');
    expect(completeProfileHref({ ...done, dataConsent: false })).toBe('/settings/account#consents');
  });

  it('send old anchors to their new section', () => {
    expect(oldAnchorTarget('#identity')).toBe('/settings/account#identity');
    expect(oldAnchorTarget('')).toBeNull();
    expect(oldAnchorTarget('#nothing')).toBeNull();
  });

  it('name a person as others see them', () => {
    expect(publicNameOf({ name: 'Anna Bērziņa', username: 'anna.b' })).toBe('@anna.b');
    expect(publicNameOf({ name: '  Anna Bērziņa ', username: null })).toBe('Anna');
  });
});
