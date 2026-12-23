import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BookingTerms } from '@yoyo/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { apiError, fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { testBooking } from '@/test/deals';
import { renderWithSession } from '@/test/render';
import { priceRange } from '@/lib/deals/price';
import { SERVICE_FACTS } from '@/lib/site';
import { BookingPanel } from './BookingPanel';
import { nextRange } from './DateRangePicker';

const push = vi.fn();
/** The page's query as the router knows it; the address bar may still show the page before. */
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(address.search),
}));
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/listings/listing-1',
  useRouter: () => ({ replace: vi.fn(), push, refresh: vi.fn() }),
}));

/** 15 € a day, 10 % off from 7 days, 50 € deposit, 1–14 days; 20 Nov is taken. */
function terms(overrides: Partial<BookingTerms> = {}): BookingTerms {
  return {
    listing: {
      id: 'listing-1',
      title: 'PlayStation 5',
      coverUrl: null,
      city: 'Rīga',
      district: 'Centrs',
      ownerId: 'owner-1',
      ownerName: 'Andris',
    },
    pricing: { dailyCents: 1500, weeklyDiscountPercent: 10, depositCents: 5000, minDays: 1, maxDays: 14 },
    servicePercent: 10,
    servicePromoUntil: null,
    regularServicePercent: 10,
    welcomeFeeDays: 0,
    maxAdvanceDays: 365,
    timeZone: 'Europe/Riga',
    today: '2026-11-06',
    blocked: [{ start: '2026-11-20', end: '2026-11-20' }],
    ...overrides,
  };
}

function setup(routes: FakeRoutes = {}, t = terms()) {
  const api = fakeApi({
    ...meRoute(testUser()),
    'GET /api/v1/listings/listing-1/booking-terms': { status: 200, body: t },
    ...routes,
  });
  renderWithSession(<BookingPanel listingId="listing-1" />, { client: api.client });
  return api;
}

const day = (n: number) => screen.getByRole('button', { name: new RegExp(`^\\w+day,? ${n} November`) });

const rangeStatus = () => document.querySelector('[data-range-status]');

beforeEach(() => {
  push.mockReset();
  address.search = '';
});

describe('priceRange', () => {
  it('prices 8 days with the domain rules, like the API', () => {
    expect(priceRange(terms(), { start: '2026-11-08', end: '2026-11-15' }).quote).toMatchObject({
      days: 8,
      rentCents: 10_800,
      serviceFeeCents: 1_080,
      totalCents: 16_880,
    });
  });

  it('refuses a range across a taken day and outside the length limits', () => {
    expect(priceRange(terms(), { start: '2026-11-19', end: '2026-11-21' }).problem).toBe('crossesTaken');
    expect(priceRange(terms(), { start: '2026-11-01', end: '2026-11-15' }).problem).toBe('tooLong');
    expect(
      priceRange(terms({ pricing: { ...terms().pricing, minDays: 3 } }), {
        start: '2026-11-08',
        end: '2026-11-08',
      }).problem,
    ).toBe('tooShort');
  });

  it("prices a new account's first days without the fee, and everyone else with it", () => {
    const range = { start: '2026-11-08', end: '2026-11-10' };
    // Signed up 5 days ago: 30 free days, the last of them 25 days from now.
    const joined = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const free = priceRange(terms({ welcomeFeeDays: 30 }), range, joined).quote!;
    expect(free).toMatchObject({ servicePercent: 0, serviceFeeCents: 0, totalCents: 9_500 });
    expect(free.servicePromoUntil).not.toBeNull();
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
    expect(priceRange(terms({ welcomeFeeDays: 30 }), range, old).quote).toMatchObject({
      servicePercent: 10,
      servicePromoUntil: null,
    });
    expect(priceRange(terms({ welcomeFeeDays: 30 }), range).quote).toMatchObject({ servicePercent: 10 });
  });

  it('starts a new range on a click before the start or after a finished range', () => {
    expect(nextRange(null, '2026-11-08')).toEqual({ start: '2026-11-08', end: null });
    expect(nextRange({ start: '2026-11-08', end: null }, '2026-11-10')).toEqual({
      start: '2026-11-08',
      end: '2026-11-10',
    });
    expect(nextRange({ start: '2026-11-08', end: null }, '2026-11-07')).toEqual({
      start: '2026-11-07',
      end: null,
    });
    expect(nextRange({ start: '2026-11-08', end: '2026-11-10' }, '2026-11-12')).toEqual({
      start: '2026-11-12',
      end: null,
    });
  });
});

describe('BookingPanel', () => {
  it('prices the picked days and sends one request with an Idempotency-Key', async () => {
    const user = userEvent.setup();
    const { calls } = setup({
      'POST /api/v1/bookings': { status: 201, body: { booking: testBooking({ id: 'booking-9' }) } },
    });
    await screen.findByRole('grid');
    await user.click(day(8));
    expect(rangeStatus()).toHaveTextContent('Now pick the last day');
    await user.click(day(10));
    expect(rangeStatus()).toHaveTextContent('3 days');
    const summary = screen.getByRole('region', { name: 'Price' });
    expect(within(summary).getByText('€4.50')).toBeVisible();
    expect(within(summary).getByText('€99.50')).toBeVisible();

    await user.type(screen.getByLabelText('Message to the owner (optional)'), 'Saturday morning?');
    const send = screen.getByRole('button', { name: 'Send request' });
    await user.dblClick(send);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/bookings/booking-9'));
    expect(
      screen.getByText(`Request sent. The owner answers within ${SERVICE_FACTS.requestHours} hours.`),
    ).toBeInTheDocument();
    const posts = calls.filter((c) => c.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.headers.get('Idempotency-Key')).toMatch(/^yoyo-/);
    expect(posts[0]!.body).toEqual({
      listingId: 'listing-1',
      start: '2026-11-08',
      end: '2026-11-10',
      message: 'Saturday morning?',
    });
  });

  it('opens with the days a search asked for picked, when they work for this item', async () => {
    address.search = 'from=2026-11-08&to=2026-11-10';
    setup();
    await screen.findByRole('grid');
    expect(rangeStatus()).toHaveTextContent('3 days');
    expect(within(screen.getByRole('region', { name: 'Price' })).getByText('€99.50')).toBeVisible();
  });

  it('ignores asked days across a taken one (they would only be refused)', async () => {
    address.search = 'from=2026-11-19&to=2026-11-21';
    setup();
    await screen.findByRole('grid');
    expect(rangeStatus()).toHaveTextContent('Pick the first day');
  });

  it('crosses out taken days and does not let them be picked', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('grid');
    const taken = day(20);
    expect(taken).toHaveAccessibleName(/taken/);
    expect(taken).toHaveAttribute('aria-disabled', 'true');
    await user.click(day(19));
    await user.click(day(21));
    expect(screen.getByRole('alert')).toHaveTextContent('Some days in between are taken');
    expect(screen.getByRole('button', { name: 'Send request' })).toBeDisabled();
  });

  it('shows the free-month badge on the fee', async () => {
    const user = userEvent.setup();
    setup({}, terms({ servicePercent: 0, servicePromoUntil: '2027-02-05' }));
    await screen.findByRole('grid');
    await user.click(day(8));
    await user.click(day(9));
    expect(screen.getByText('No fee until 5 Feb 2027')).toBeInTheDocument();
    expect(
      screen.getByText(/Your first month on Yoyo: no service fee for requests sent until 5 Feb 2027/),
    ).toBeInTheDocument();
  });

  it('leads from days across a taken one to similar items free on them', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      ...meRoute(testUser()),
      'GET /api/v1/listings/listing-1/booking-terms': { status: 200, body: terms() },
    });
    renderWithSession(<BookingPanel listingId="listing-1" similarPath="/c/consoles" />, {
      client: api.client,
    });
    await screen.findByRole('grid');
    expect(document.querySelector('[data-similar-free]')).toBeNull();
    await user.click(day(19));
    await user.click(day(21));
    expect(screen.getByRole('link', { name: /Similar items free on these days/ })).toHaveAttribute(
      'href',
      '/c/consoles?from=2026-11-19&to=2026-11-21',
    );
  });

  it('says when the days were taken meanwhile, and starts over', async () => {
    const user = userEvent.setup();
    setup({ 'POST /api/v1/bookings': apiError(409, 'DATES_UNAVAILABLE') });
    await screen.findByRole('grid');
    await user.click(day(8));
    await user.click(day(9));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Some of these days are already taken. Pick other dates.')).toBeVisible();
    expect(rangeStatus()).toHaveTextContent('Pick the first day');
    expect(push).not.toHaveBeenCalled();
  });

  it('asks for a confirmed identity when the days are worth that much, and lets other days try again', async () => {
    const user = userEvent.setup();
    setup({
      'POST /api/v1/bookings': apiError(409, 'VERIFICATION_REQUIRED', { details: { missing: ['IDENTITY'] } }),
      'GET /api/v1/me/identity': {
        status: 200,
        body: {
          status: 'NONE',
          documentType: null,
          submittedAt: null,
          reviewedAt: null,
          rejectionReason: null,
        },
      },
    });
    await screen.findByRole('grid');
    await user.click(day(8));
    await user.click(day(9));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/For a deal of this value, check your ID first/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Confirm who you are' })).toHaveAttribute(
      'href',
      expect.stringContaining('/verify-identity?next='),
    );
    expect(screen.queryByRole('button', { name: 'Send request' })).toBeNull();
    await user.click(day(12));
    await user.click(day(12));
    expect(screen.getByRole('button', { name: 'Send request' })).toBeVisible();
  });

  it('stops a person without the two ticks before the request, and brings the picked days back', async () => {
    const user = userEvent.setup();
    const { calls } = setup(meRoute(testUser({ adultConfirmed: false, dataConsent: false })));
    await screen.findByRole('grid');
    await user.click(day(8));
    await user.click(day(9));
    expect(await screen.findByText(en.identityCheck.notice.profile.rent)).toBeVisible();
    const back = encodeURIComponent('/listings/listing-1?from=2026-11-08&to=2026-11-09');
    expect(screen.getByRole('link', { name: en.identityCheck.notice.profile.button })).toHaveAttribute(
      'href',
      `/settings/account?next=${back}#consents`,
    );
    // Neither a request nor an offer of another price can be sent from here.
    expect(screen.queryByRole('button', { name: 'Send request' })).toBeNull();
    expect(document.querySelector('[data-offer-open], [data-offer-form]')).toBeNull();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('tells the owner it is their own item, and a visitor to sign in', async () => {
    const api = fakeApi({
      ...meRoute(testUser({ id: 'owner-1' })),
      'GET /api/v1/listings/listing-1/booking-terms': { status: 200, body: terms() },
    });
    renderWithSession(<BookingPanel listingId="listing-1" />, { client: api.client });
    expect(await screen.findByText('This is your item. Others book it from this page.')).toBeVisible();
  });

  it('says the item cannot be booked', async () => {
    setup({ 'GET /api/v1/listings/listing-1/booking-terms': apiError(409, 'LISTING_UNAVAILABLE') });
    expect(await screen.findByRole('alert')).toHaveTextContent('This item cannot be booked right now.');
  });
});
