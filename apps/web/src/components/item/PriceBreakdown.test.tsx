import { screen, within } from '@testing-library/react';
import type { BookingTerms } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import deals from '../../../messages/deals/en.json';
import { money } from '@/lib/deals/money';
import { priceRange } from '@/lib/deals/price';
import { renderWithIntl } from '@/test/render';
import { PriceBreakdown } from './PriceBreakdown';

const s = deals.booking.summary;

/** 15 € a day, 10 % off from 7 days, 50 € deposit, 1–30 days, a 10 % service fee. */
function terms(overrides: Partial<BookingTerms['pricing']> = {}, servicePercent = 10): BookingTerms {
  return {
    listing: {
      id: 'l1',
      title: 'Drill',
      coverUrl: null,
      city: 'Rīga',
      district: 'Centrs',
      ownerId: 'owner-1',
      ownerName: 'Andris',
    },
    pricing: {
      dailyCents: 1500,
      weeklyDiscountPercent: 10,
      depositCents: 5000,
      minDays: 1,
      maxDays: 30,
      ...overrides,
    },
    servicePercent,
    servicePromoUntil: null,
    regularServicePercent: servicePercent,
    welcomeFeeDays: 0,
    maxAdvanceDays: 180,
    timeZone: 'Europe/Riga',
    today: '2026-12-01',
    blocked: [],
  };
}

/** The amount on the row whose name matches, as the page shows it. */
function amountOf(name: RegExp | string): string {
  const term = screen.getByText(name, { selector: 'dt, dt *' });
  const row = term.closest('div')!;
  return within(row).getByRole('definition').textContent ?? '';
}

describe('PriceBreakdown', () => {
  // The same inputs through the one domain quote the booking already uses: the rows are its numbers, not new maths.
  const cases = [
    { name: '3 days, no discount', pricing: {}, range: { start: '2026-12-05', end: '2026-12-07' } },
    { name: '7 days, weekly discount', pricing: {}, range: { start: '2026-12-05', end: '2026-12-11' } },
    {
      name: '2 days, no deposit',
      pricing: { depositCents: 0, dailyCents: 999 },
      range: { start: '2026-12-02', end: '2026-12-03' },
    },
  ];

  for (const { name, pricing, range } of cases) {
    it(`shows the existing quote's numbers: ${name}`, () => {
      const { quote } = priceRange(terms(pricing), range);
      expect(quote).not.toBeNull();
      renderWithIntl(<PriceBreakdown quote={quote} depositCents={terms(pricing).pricing.depositCents} />);
      const q = quote!;
      expect(amountOf(new RegExp(`× ${q.days} days`))).toBe(money(q.baseCents, 'en'));
      expect(amountOf(/^Service fee/)).toBe(money(q.serviceFeeCents, 'en'));
      expect(amountOf(s.total)).toBe(money(q.totalCents, 'en'));
      expect(document.querySelector('[data-total]')).toHaveTextContent(money(q.totalCents, 'en'));
      if (q.discountCents > 0) {
        expect(amountOf(/^Weekly discount/)).toBe(money(-q.discountCents, 'en'));
      } else {
        expect(screen.queryByText(/^Weekly discount/)).toBeNull();
      }
      if (q.depositCents > 0) expect(amountOf(s.deposit)).toBe(money(q.depositCents, 'en'));
      else expect(screen.queryByText(s.deposit)).toBeNull();
    });
  }

  it('before days are picked: the deposit held and a hint, no made-up total', () => {
    renderWithIntl(<PriceBreakdown quote={null} depositCents={5000} />);
    expect(screen.getByText(s.empty)).toBeInTheDocument();
    expect(amountOf('Deposit (comes back)')).toBe('€50.00');
    expect(document.querySelector('[data-total]')).toBeNull();
  });

  it('writes money in the page language', () => {
    const { quote } = priceRange(terms(), { start: '2026-12-05', end: '2026-12-07' });
    renderWithIntl(<PriceBreakdown quote={quote} depositCents={5000} />, 'lv');
    // textContent, not toHaveTextContent: the amount keeps its no-break space, which that matcher folds.
    expect(document.querySelector('[data-total]')?.textContent).toBe(money(quote!.totalCents, 'lv'));
  });

  it('keeps a valid definition list: every row a div of dt and dd right under the dl (axe)', () => {
    const { quote } = priceRange(terms(), { start: '2026-12-02', end: '2026-12-08' });
    const { container } = renderWithIntl(<PriceBreakdown quote={quote} depositCents={5000} />);
    for (const row of container.querySelectorAll('dl > *')) {
      expect(row.tagName).toBe('DIV');
      expect([...row.children].map((child) => child.tagName).sort()).toEqual(['DD', 'DT']);
    }
  });
});
