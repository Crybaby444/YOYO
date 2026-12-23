import { describe, expect, it } from 'vitest';
import { firstName, publicName } from './public-name';

describe('publicName', () => {
  it('is the @username, else only the first name; a deleted account says so', () => {
    expect(publicName({ name: 'Olga Kalniņa', username: 'olga.k' })).toBe('@olga.k');
    expect(publicName({ name: 'Gina  Google', username: null })).toBe('Gina');
    expect(publicName({ name: 'Olga Kalniņa', username: 'olga.k', deletedAt: new Date() })).toBe(
      'Deleted user',
    );
  });
});

describe('firstName', () => {
  it('is the first word of the full name only, never the surname', () => {
    expect(firstName({ name: 'Olga Kalniņa' })).toBe('Olga');
    expect(firstName({ name: '  Jānis   Ozols Bērziņš ' })).toBe('Jānis');
    expect(firstName({ name: 'Anna-Marija\tLiepa' })).toBe('Anna-Marija');
    expect(firstName({ name: 'Boris' })).toBe('Boris');
  });

  it('is null for a deleted account or an empty name', () => {
    expect(firstName({ name: 'Olga Kalniņa', deletedAt: new Date() })).toBeNull();
    expect(firstName({ name: '   ' })).toBeNull();
    expect(firstName({ name: '' })).toBeNull();
  });
});
