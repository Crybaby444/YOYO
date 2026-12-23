import { describe, expect, it } from 'vitest';
import { HOME_ORDER } from './order';

describe('the home’s order (T-119: things first, one idea per block, no closing call)', () => {
  it('real things right after the hero, the lender’s turn after how it works, the fee once, then the doubts; no closing call', () => {
    expect([...HOME_ORDER]).toEqual([
      'hero',
      'near',
      'recent',
      'categories',
      'how',
      'earn',
      'fee',
      'reviews',
      'questions',
    ]);
  });
});
