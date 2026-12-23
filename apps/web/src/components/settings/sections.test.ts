import { describe, expect, it } from 'vitest';
import {
  completeProfileHref,
  profileFinished,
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

  it('carry the page that asked along, before the anchor', () => {
    const user = { username: 'anna', adultConfirmed: false, dataConsent: true };
    const back = '/listings/x?from=2026-11-08&to=2026-11-09';
    const next = encodeURIComponent(back);
    expect(completeProfileHref(user, back)).toBe(`/settings/account?next=${next}#consents`);
    expect(completeProfileHref({ ...user, username: null }, back)).toBe(`/settings/profile?next=${next}`);
  });

  it('call a profile finished with the username and both ticks, and never ask staff', () => {
    const done = { username: 'anna', adultConfirmed: true, dataConsent: true, role: 'USER' } as const;
    expect(profileFinished(done)).toBe(true);
    expect(profileFinished({ ...done, username: null })).toBe(false);
    expect(profileFinished({ ...done, adultConfirmed: false })).toBe(false);
    expect(profileFinished({ ...done, dataConsent: false })).toBe(false);
    expect(profileFinished({ ...done, username: null, dataConsent: false, role: 'ADMIN' })).toBe(true);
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
