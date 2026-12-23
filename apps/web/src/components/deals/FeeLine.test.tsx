import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { FeeLine } from './FeeLine';

describe('FeeLine in a first month without the fee', () => {
  it.each(['en', 'lv', 'ru'] as const)('says it in one sentence with one full stop (%s)', (locale) => {
    const quote = { servicePercent: 10, serviceFeeCents: 0, servicePromoUntil: '2027-01-22' };
    const { container } = renderWithIntl(<FeeLine quote={quote} />, locale);
    const tag = container.querySelector('[data-fee-promo]')!;
    expect(tag.getAttribute('title')).toMatch(/[^.]\.$/);
    expect(tag.querySelector('.sr-only')).toHaveTextContent(/[^.]\.$/);
  });
});
