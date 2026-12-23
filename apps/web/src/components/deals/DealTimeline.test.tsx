import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { testBooking } from '@/test/deals';
import { renderWithIntl } from '@/test/render';
import { DealTimeline } from './DealTimeline';

const handover = () => document.querySelector('[data-step="handover"]')!;

describe('DealTimeline', () => {
  it('names the handover day instead of "now" while it is days ahead', () => {
    const booking = testBooking({
      status: 'PAID',
      period: { start: '2099-03-10', end: '2099-03-12' },
      actions: ['CANCEL'],
    });
    renderWithIntl(<DealTimeline booking={booking} history={[]} onDeadline={() => {}} />, 'ru');
    expect(handover()).toHaveAttribute('data-state', 'current');
    expect(handover()).toHaveTextContent('10 мар.');
    expect(handover()).not.toHaveTextContent('Сейчас');
    expect(screen.getByText(/^Встреча — 10 мар\. или накануне вечером\./)).toBeVisible();
  });

  it('says "now" on the meeting day', () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Riga' }).format(new Date());
    const booking = testBooking({
      status: 'PAID',
      period: { start: today, end: today },
      actions: ['MARK_HANDED_OVER'],
    });
    renderWithIntl(<DealTimeline booking={booking} history={[]} onDeadline={() => {}} />, 'ru');
    expect(handover()).toHaveTextContent('Сейчас');
    expect(
      screen.getByText(
        'Встретьтесь и подтвердите передачу здесь оба. После этого плата за аренду уходит владельцу.',
      ),
    ).toBeVisible();
  });

  it('gives the payment window in hours from the booking settings once both have signed', () => {
    const booking = testBooking({
      status: 'ACCEPTED',
      hasContract: true,
      renterSignedAt: '2026-11-06T11:00:00.000Z',
      ownerSignedAt: '2026-11-06T11:30:00.000Z',
      actions: ['PAY'],
    });
    renderWithIntl(<DealTimeline booking={booking} history={[]} onDeadline={() => {}} />, 'en');
    expect(document.querySelector('[data-step="pay"]')).toHaveTextContent(
      'Renter pays, deposit held by Yoyo',
    );
    expect(
      screen.getByText(
        'Pay within 24 hours of the acceptance, by the end of the first rental day at the latest. Yoyo keeps the rent until the handover and the deposit until the check.',
      ),
    ).toBeVisible();
  });

  it('gives the owner’s check window in hours while the item is back', () => {
    const booking = testBooking({
      status: 'RETURNED',
      viewerRole: 'OWNER',
      paymentMethod: 'CARD',
      hasContract: true,
      actions: ['ALL_FINE', 'REPORT_DAMAGE'],
    });
    renderWithIntl(<DealTimeline booking={booking} history={[]} onDeadline={() => {}} />, 'en');
    expect(screen.getByText('The owner has 48 hours. No report means the deposit goes back.')).toBeVisible();
  });
});
