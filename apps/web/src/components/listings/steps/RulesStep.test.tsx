import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

const r = en.builder.rules;

function renderRules(listing = ownerListing()) {
  const { client, calls } = fakeApi({ ...meRoute(testUser()), ...categoriesRoute, ...echoListing(listing) });
  renderWithSession(<ListingBuilder initial={listing} initialStep="rules" />, { client });
  return () => calls.filter((c) => c.method === 'PATCH').map((c) => c.body as Record<string, unknown>);
}

describe('RulesStep', () => {
  it('shows no ready-made rules; one saved earlier can be removed', async () => {
    const user = userEvent.setup();
    const patches = renderRules(ownerListing({ rules: { preset: ['ID_AT_PICKUP'], custom: [] } }));
    expect(screen.queryByRole('checkbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: `Remove “${en.listingRules.ID_AT_PICKUP}”` }));
    await waitFor(() => expect(patches().at(-1)).toMatchObject({ rules: { preset: [] } }), { timeout: 3000 });
  });

  it('adds own rules up to five and checks their length', async () => {
    const user = userEvent.setup();
    const patches = renderRules(
      ownerListing({ rules: { preset: [], custom: ['Return it charged', 'b1', 'c22', 'd333'] } }),
    );
    await user.click(screen.getByRole('button', { name: r.add }));
    expect(screen.getByRole('button', { name: r.add })).toBeDisabled();
    await user.type(screen.getByLabelText('Rule 5'), 'No stickers on it');
    await user.tab();
    // Autosave holds the too-short rule 2 back, and it says why.
    await waitFor(() => expect(screen.getByLabelText('Rule 2')).toHaveAttribute('aria-invalid', 'true'), {
      timeout: 3000,
    });
    expect(screen.getByText('At least 3 characters.')).toBeVisible();
    // A rule too short is held back; the whole set is saved once it is fixed.
    await user.type(screen.getByLabelText('Rule 2'), '22');
    await waitFor(
      () =>
        expect(patches().at(-1)).toMatchObject({
          rules: { custom: ['Return it charged', 'b122', 'c22', 'd333', 'No stickers on it'] },
        }),
      { timeout: 3000 },
    );
  });

  it('names the cancellation policies with the texts the listing reads', () => {
    renderRules(ownerListing({ cancellationPolicy: 'MODERATE' }));
    expect(screen.getByText(en.cancellation.MODERATE)).toBeVisible();
    for (const name of Object.values(en.cancellation.names))
      expect(screen.getByText(name)).toBeInTheDocument();
  });

  it('removes a rule', async () => {
    const user = userEvent.setup();
    const patches = renderRules(ownerListing({ rules: { preset: [], custom: ['Return it charged'] } }));
    await user.click(screen.getByRole('button', { name: 'Remove rule 1' }));
    await waitFor(() => expect(patches().at(-1)).toMatchObject({ rules: { custom: [] } }), { timeout: 3000 });
  });
});
