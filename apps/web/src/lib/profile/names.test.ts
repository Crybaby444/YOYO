import { describe, expect, it } from 'vitest';
import { profileNames } from './names';

describe('profileNames', () => {
  it('is the first name over the handle', () => {
    expect(profileNames({ name: '@ilze.b', username: 'ilze.b', firstName: 'Ilze' })).toEqual({
      first: 'Ilze',
      handle: '@ilze.b',
    });
  });

  it('is the handle alone when there is no first name', () => {
    expect(profileNames({ name: '@ilze.b', username: 'ilze.b', firstName: null })).toEqual({
      first: null,
      handle: '@ilze.b',
    });
  });

  it('is the name alone for someone without a username, and for a deleted account', () => {
    expect(profileNames({ name: 'Ilze', username: null, firstName: 'Ilze' })).toEqual({
      first: 'Ilze',
      handle: null,
    });
    expect(profileNames({ name: 'Deleted user', username: null, firstName: null }).first).toBe(
      'Deleted user',
    );
  });
});
