import { describe, expect, it } from 'vitest';
import { shouldAnimateViewTransition } from './view-transition';

describe('shouldAnimateViewTransition', () => {
  it('animates only when motion is allowed and View Transitions are supported', () => {
    expect(shouldAnimateViewTransition(false, true)).toBe(true);
  });

  it('never animates for people who prefer reduced motion', () => {
    expect(shouldAnimateViewTransition(true, true)).toBe(false);
    expect(shouldAnimateViewTransition(true, false)).toBe(false);
  });

  it('falls back to an instant switch without View Transitions', () => {
    expect(shouldAnimateViewTransition(false, false)).toBe(false);
  });
});
