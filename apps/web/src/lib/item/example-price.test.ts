import { describe, expect, it } from 'vitest';
import { availableItem } from '@/test/catalog';
import { exampleDays, examplePrice } from './example-price';

describe('examplePrice: the price section’s worked example, from the domain’s own quote', () => {
  it('takes a week when the item can be rented for one, so the weekly discount shows', () => {
    const item = availableItem({ minDays: 1, maxDays: 30 });
    expect(exampleDays(item.listing)).toBe(7);
    // 15 € × 7 = 105 €, 10 % off from 7 days = 10.50 €, fee 10 % of 94.50 € = 9.45 €, deposit 50 €.
    expect(examplePrice(item)).toMatchObject({
      days: 7,
      dailyCents: 1500,
      baseCents: 10500,
      discountPercent: 10,
      discountCents: 1050,
      rentCents: 9450,
      servicePercent: 10,
      serviceFeeCents: 945,
      depositCents: 5000,
      totalCents: 9450 + 945 + 5000,
    });
  });

  it('keeps to the item’s own minimum and maximum days', () => {
    expect(exampleDays(availableItem({ minDays: 10, maxDays: 30 }).listing)).toBe(10);
    expect(exampleDays(availableItem({ minDays: 1, maxDays: 3 }).listing)).toBe(3);
  });

  it('uses the fee a visitor pays now (the item’s booking terms)', () => {
    const item = {
      ...availableItem(),
      booking: { servicePercent: 0, maxAdvanceDays: 180, today: '2026-12-01' },
    };
    expect(examplePrice(item)?.serviceFeeCents).toBe(0);
  });

  it('has no example without a price', () => {
    expect(examplePrice(availableItem({ dailyCents: null }))).toBeNull();
  });
});
