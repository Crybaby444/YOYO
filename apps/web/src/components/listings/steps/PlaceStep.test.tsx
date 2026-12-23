import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GEO_ATTRIBUTION } from '@yoyo/shared';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../../messages/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { categoriesRoute, echoListing, ownerListing } from '@/test/listings';
import { renderWithSession } from '@/test/render';
import { ListingBuilder } from '../ListingBuilder';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/listings/x/edit',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const pl = en.builder.place;
const riga = {
  label: 'Brīvības iela 1, Centrs, Rīga',
  city: 'Rīga',
  district: 'Centrs',
  country: 'LV',
  lat: 56.949649,
  lng: 24.105186,
};

const jurmala = { ...riga, label: 'Jomas iela 1, Jūrmala', city: 'Jūrmala', district: null };

function renderPlaceWithCalls() {
  return renderPlaceInner().calls;
}

function renderPlace(found: unknown[] = [riga]) {
  const { calls } = renderPlaceInner(found);
  return () => calls.filter((c) => c.method === 'PATCH').map((c) => c.body as Record<string, unknown>);
}

function renderPlaceInner(found: unknown[] = [riga]) {
  const listing = ownerListing();
  const { client, calls } = fakeApi({
    ...meRoute(testUser()),
    ...categoriesRoute,
    ...echoListing(listing),
    'GET /api/v1/geo/search': { status: 200, body: { results: found, attribution: GEO_ATTRIBUTION } },
    'PUT /api/v1/listings/listing-1/unavailability': (body) => ({
      status: 200,
      body: { periods: (body as { periods: unknown }).periods, version: 9 },
    }),
  });
  renderWithSession(<ListingBuilder initial={listing} initialStep="place" />, { client });
  return { calls };
}

describe('PlaceStep', () => {
  it('sets the point, city and district from a found address; the preview shows only the district', async () => {
    const user = userEvent.setup();
    const patches = renderPlace();
    await user.type(screen.getByRole('combobox', { name: pl.search }), 'Brīvības');
    await user.click(await screen.findByRole('option', { name: riga.label }));

    await waitFor(
      () =>
        expect(patches().at(-1)).toMatchObject({
          lat: riga.lat,
          lng: riga.lng,
          city: 'Rīga',
          district: 'Centrs',
        }),
      {
        timeout: 3000,
      },
    );
    // Both parts came with the address: no city or district field.
    expect(screen.queryByLabelText(pl.city)).toBeNull();
    expect(screen.queryByLabelText(pl.district)).toBeNull();
    const preview = screen.getAllByRole('figure', { name: en.builder.preview.label })[0]!;
    expect(within(preview).getByText('Rīga, Centrs')).toBeVisible();
    expect(preview.innerHTML).not.toMatch(/56[.,]9|24[.,]1/);
  });

  it('shows only the district field when the address has no district', async () => {
    const user = userEvent.setup();
    const patches = renderPlace([jurmala]);
    await user.type(screen.getByRole('combobox', { name: pl.search }), 'Jomas');
    await user.click(await screen.findByRole('option', { name: jurmala.label }));
    expect(screen.queryByLabelText(pl.city)).toBeNull();
    await user.type(screen.getByLabelText(pl.district), 'Majori');
    await waitFor(() => expect(patches().at(-1)).toMatchObject({ city: 'Jūrmala', district: 'Majori' }), {
      timeout: 3000,
    });
  });

  it('sends a date change still waiting when the person moves to another step', async () => {
    const user = userEvent.setup();
    const calls = renderPlaceWithCalls();
    await user.click(
      screen
        .getAllByRole('button', { name: /, 20\d\d$/ })
        .find((day) => day.getAttribute('aria-disabled') !== 'true')!,
    );
    await user.click(screen.getByRole('link', { name: /Price/ }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'PUT' && c.path.endsWith('/unavailability'))).toBe(true),
    );
  });
});
