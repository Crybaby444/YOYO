import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BookingTerms } from '@yoyo/shared';
import { describe, expect, it, vi } from 'vitest';
import deals from '../../../messages/deals/en.json';
import en from '../../../messages/en.json';
import { money } from '@/lib/deals/money';
import { priceRange } from '@/lib/deals/price';
import { availableItem } from '@/test/catalog';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { BookingPanel } from './BookingPanel';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/listings/cm1abcdefg-cordless-drill',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const TERMS: BookingTerms = {
  listing: {
    id: 'cm1abcdefg',
    title: 'Cordless drill',
    coverUrl: null,
    city: 'Rīga',
    district: 'Centrs',
    ownerId: 'owner-1',
    ownerName: 'Jānis',
  },
  pricing: { dailyCents: 1500, weeklyDiscountPercent: 10, depositCents: 5000, minDays: 1, maxDays: 30 },
  servicePercent: 10,
  servicePromoUntil: null,
  regularServicePercent: 10,
  welcomeFeeDays: 0,
  maxAdvanceDays: 180,
  timeZone: 'Europe/Riga',
  today: '2026-12-01',
  blocked: [],
};

function renderPanel(userId: string | null) {
  const api = fakeApi({
    ...meRoute(userId ? testUser({ id: userId }) : null),
    'GET /api/v1/listings/cm1abcdefg/booking-terms': { status: 200, body: TERMS },
  });
  renderWithSession(<BookingPanel item={availableItem()} />, {
    client: api.client,
    hasSession: userId !== null,
  });
  return api;
}

describe('item BookingPanel', () => {
  it('starts with the phone bar hidden, as the server renders it, until the observer says the panel is away', () => {
    // An observer that never reports: the first client render must match the server's (bar hidden).
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );
    renderPanel(null);
    const bar = document.querySelector('[data-book-bar]')!;
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    // "€15 / day · Request": the price and the one step, as the phone bar says it.
    expect(bar).toHaveTextContent('€15 / day');
    expect(
      within(bar as HTMLElement).getByRole('button', { name: en.item.booking.request, hidden: true }),
    ).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('shows the price a day and the weekly discount, then From / Until, the price rows and the request', async () => {
    const api = renderPanel(null);
    expect(screen.getAllByText('€15 / day')[0]).toBeInTheDocument();
    expect(screen.getByText('−10% from 7 days')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: deals.booking.dates })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: new RegExp(`^${deals.booking.fromField}`) }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: new RegExp(`^${deals.booking.untilField}`) }),
    ).toBeInTheDocument();
    // Before days are picked the rows say what is held, and how to see the price.
    const rows = document.querySelector('[data-price-breakdown]')!;
    // Not a landmark: the page's own Price section is the one region with that name (axe landmark-unique).
    expect(rows).toHaveAttribute('role', 'group');
    expect(rows).toHaveTextContent(deals.booking.summary.empty);
    expect(rows).toHaveTextContent('€50.00');
    expect(screen.getByRole('link', { name: deals.booking.signIn })).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent('/listings/cm1abcdefg-cordless-drill')}`,
    );
    // The one line about when money moves stays as it is today.
    expect(screen.getByText(deals.booking.noCharge)).toBeInTheDocument();
    // Stacked: the side column is too narrow for the calendar and the price next to each other.
    expect(document.querySelector('[data-booking-panel]')!.className).not.toMatch(/grid-cols/);
    expect(api.calls.some((call) => call.path === '/api/v1/listings/cm1abcdefg/booking-terms')).toBe(true);
  });

  it('From opens the calendar; two days picked close it, fill the fields and price them with the same quote', async () => {
    const user = userEvent.setup();
    renderPanel(null);
    const from = await screen.findByRole('button', { name: new RegExp(`^${deals.booking.fromField}`) });
    expect(from).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('grid')).toBeNull();
    await user.click(from);
    expect(from).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('grid')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^\w+day,? 5 December/ }));
    await user.click(screen.getByRole('button', { name: /^\w+day,? 11 December/ }));
    expect(screen.queryByRole('grid')).toBeNull();
    expect(from).toHaveTextContent('5 Dec');
    expect(
      screen.getByRole('button', { name: new RegExp(`^${deals.booking.untilField}`) }),
    ).toHaveTextContent('11 Dec');
    expect(document.querySelector('[data-range-status]')).toHaveTextContent('7 days');
    const { quote } = priceRange(TERMS, { start: '2026-12-05', end: '2026-12-11' });
    expect(document.querySelector('[data-total]')?.textContent).toBe(money(quote!.totalCents, 'en'));
    expect(document.querySelector('[data-price-breakdown]')).toHaveTextContent(money(quote!.baseCents, 'en'));
    expect(document.querySelector('[data-price-breakdown]')).toHaveTextContent(
      money(quote!.serviceFeeCents, 'en'),
    );
  });

  it('tells the owner it is their own item, with nothing to send', async () => {
    renderPanel('owner-1');
    expect(await screen.findByText(deals.booking.own)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: deals.booking.send })).toBeNull();
  });
});
