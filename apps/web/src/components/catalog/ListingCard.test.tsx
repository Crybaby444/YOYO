import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { catalogItem } from '@/test/catalog';
import { apiError, fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ListingCard } from './ListingCard';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/search',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

describe('ListingCard', () => {
  it('one link to the item, the price, deposit, discount and place; the photo box is sized before it loads', async () => {
    const api = fakeApi(meRoute(null));
    renderWithSession(<ListingCard item={catalogItem({ contentLocale: 'lv' })} />, {
      client: api.client,
      hasSession: false,
    });
    const link = screen.getByRole('link', { name: 'Cordless drill' });
    expect(link).toHaveAttribute('href', '/listings/cm1abcdefg-cordless-drill');
    expect(link.closest('h3')).toHaveAttribute('lang', 'lv');
    expect(screen.getByText('€15 / day')).toBeInTheDocument();
    expect(screen.getByText('Deposit €50')).toBeInTheDocument();
    expect(screen.getByText('−10% for a week')).toBeInTheDocument();
    // The district is a chip beside the deposit.
    expect(screen.getByText('Centrs')).toHaveAttribute('data-card-chip');
    const photo = document.querySelector('img')!;
    expect(photo).toHaveAttribute('width', '640');
    expect(photo).toHaveAttribute('height', '480');
  });

  it('a cover that cannot be loaded leaves the card’s own “No photo”, and another cover gets its own try', async () => {
    const item = catalogItem();
    const other = { ...item, cover: { ...item.cover!, card: 'https://example.test/another-cover.jpg' } };
    function Swap() {
      const [swapped, setSwapped] = useState(false);
      return (
        <>
          <button onClick={() => setSwapped(true)}>swap</button>
          <ListingCard item={swapped ? other : item} />
        </>
      );
    }
    const { client } = fakeApi(meRoute(null));
    const { container } = renderWithSession(<Swap />, { client, hasSession: false });
    expect(screen.queryByText(en.catalog.card.noPhoto)).toBeNull();
    fireEvent.error(container.querySelector('article img')!);
    expect(container.querySelector('article img')).toBeNull();
    expect(screen.getByText(en.catalog.card.noPhoto)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'swap' }));
    expect(container.querySelector('article img')).toHaveAttribute('src', other.cover.card);
    expect(screen.queryByText(en.catalog.card.noPhoto)).toBeNull();
  });

  describe('a cover that settled before React was there to listen (the server’s HTML)', () => {
    const settled = (naturalWidth: number) => {
      vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
      vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(naturalWidth);
    };
    afterEach(() => vi.restoreAllMocks());
    const card = () =>
      renderWithSession(<ListingCard item={catalogItem()} />, {
        client: fakeApi(meRoute(null)).client,
        hasSession: false,
      });

    it('failed: “No photo”', () => {
      settled(0);
      const { container } = card();
      expect(container.querySelector('article img')).toBeNull();
      expect(screen.getByText(en.catalog.card.noPhoto)).toBeInTheDocument();
    });

    it('loaded: the photo stays', () => {
      settled(640);
      const { container } = card();
      expect(container.querySelector('article img')).toBeInTheDocument();
      expect(screen.queryByText(en.catalog.card.noPhoto)).toBeNull();
    });
  });

  describe('the results card (T-100)', () => {
    const render = (overrides: Parameters<typeof catalogItem>[0] = {}, category?: string) =>
      renderWithSession(<ListingCard item={catalogItem(overrides)} category={category} />, {
        client: fakeApi(meRoute(null)).client,
        hasSession: false,
      });

    it('tags an item whose owner has the ID checked, and no other', () => {
      const { unmount } = render({ ownerVerified: true });
      expect(screen.getByText(en.catalog.card.idChecked)).toHaveAttribute('data-id-checked');
      unmount();
      render({ ownerVerified: false });
      expect(screen.queryByText(en.catalog.card.idChecked)).toBeNull();
    });

    it('counts the photos "1/N" on the cover when there are several, read out as the number of photos', () => {
      const { container, unmount } = render({ photoCount: 5 });
      const count = container.querySelector('[data-photo-count]')!;
      expect(count).toHaveTextContent('1/5');
      expect(count).toHaveAttribute('aria-label', '5 photos');
      unmount();
      const one = render({ photoCount: 1 });
      expect(one.container.querySelector('[data-photo-count]')).toBeNull();
      one.unmount();
      const none = render({ photoCount: 0, cover: null });
      expect(none.container.querySelector('[data-photo-count]')).toBeNull();
    });

    it('meta line: the category, then the stars and how many reviews', () => {
      const { container } = render({ rating: 4.86, reviewCount: 14 }, 'Drills');
      const meta = container.querySelector('[data-card-meta]')!;
      expect(meta).toHaveTextContent('Drills · ★ 4.9 (14)');
      expect(meta).toHaveClass('type-caption'); // small, bold, uppercase (globals.css)
    });

    it('meta line without reviews: the category alone, no star', () => {
      const { container } = render({ rating: null, reviewCount: 0 }, 'Drills');
      const meta = container.querySelector('[data-card-meta]')!;
      expect(meta).toHaveTextContent(/^Drills$/);
      expect(meta.textContent).not.toContain('★');
    });

    it('no category and no reviews: no meta line at all', () => {
      const { container } = render();
      expect(container.querySelector('[data-card-meta]')).toBeNull();
    });

    it('chips: the deposit and the district; "No deposit" when there is none; the city without a district', () => {
      const { container, unmount } = render({ depositCents: 6000, district: 'Teika' });
      const chips = [...container.querySelectorAll('[data-card-chip]')].map((c) => c.textContent);
      expect(chips).toEqual(['Deposit €60', 'Teika']);
      unmount();
      const free = render({ depositCents: 0, district: null, city: 'Rīga' });
      expect([...free.container.querySelectorAll('[data-card-chip]')].map((c) => c.textContent)).toEqual([
        en.catalog.card.noDeposit,
        'Rīga',
      ]);
    });

    it('the price a day in the display face', () => {
      render({ dailyCents: 900 });
      expect(screen.getByText('€9 / day')).toHaveClass('font-display', 'uppercase');
    });
  });

  it('the discount badge is its words alone, the same air on both sides (no dot)', () => {
    renderWithSession(<ListingCard item={catalogItem({ weeklyDiscountPercent: 10 })} />, {
      client: fakeApi(meRoute(null)).client,
      hasSession: false,
    });
    const badge = screen.getByText(en.catalog.card.weekly.replace('{percent}', '10'));
    expect(badge).toHaveClass('px-2.5');
    expect(badge.children).toHaveLength(0);
  });

  it('with dates chosen, also says what the rent comes to for them, the weekly discount included', async () => {
    const api = fakeApi(meRoute(null));
    renderWithSession(
      <ListingCard item={catalogItem({ dailyCents: 1000, weeklyDiscountPercent: 10 })} days={7} />,
      { client: api.client, hasSession: false },
    );
    expect(await screen.findByText('€63 for 7 days')).toBeInTheDocument();
  });

  it('takes the searched days along to the item, so its calendar opens with them picked', async () => {
    const api = fakeApi({ ...meRoute(null) });
    renderWithSession(
      <ListingCard item={catalogItem()} days={3} dates={{ from: '2026-12-11', to: '2026-12-13' }} />,
      { client: api.client, hasSession: false },
    );
    expect(screen.getByRole('link', { name: 'Cordless drill' }).getAttribute('href')).toMatch(
      /\?from=2026-12-11&to=2026-12-13$/,
    );
  });

  it('gives the heart a touch area wider than its circle, so a near miss does not open the item', async () => {
    const api = fakeApi(meRoute(null));
    renderWithSession(<ListingCard item={catalogItem()} />, { client: api.client, hasSession: false });
    const heart = await screen.findByRole('button', { name: /favourites/i });
    expect(heart.className).toMatch(/before:-inset-/);
  });

  it('puts the heart on the card, above the link (not below it)', async () => {
    const api = fakeApi(meRoute(null));
    renderWithSession(<ListingCard item={catalogItem()} />, { client: api.client, hasSession: false });
    const heart = await screen.findByRole('button', { name: 'Add “Cordless drill” to favourites' });
    expect(heart.className).toMatch(/(^|\s)absolute(\s|$)/);
    expect(heart.className).not.toMatch(/(^|\s)relative(\s|$)/);
  });
});

describe('HeartButton', () => {
  it('turns on at once, then puts itself back and says so when the API refuses', async () => {
    const user = userEvent.setup();
    let refuse = () => {};
    const refused = new Promise<void>((resolve) => (refuse = resolve));
    const api = fakeApi({
      ...meRoute(testUser()),
      'GET /api/v1/me/favorites/ids': { status: 200, body: { ids: [] } },
      // Held until the test has seen the heart on, then refused.
      'PUT /api/v1/me/favorites/cm1abcdefg': async () => {
        await refused;
        return apiError(500, 'INTERNAL');
      },
    });
    renderWithSession(<ListingCard item={catalogItem()} />, { client: api.client });
    const heart = await screen.findByRole('button', { name: 'Add “Cordless drill” to favourites' });
    await waitFor(() => expect(heart).toBeEnabled());
    await user.click(heart);
    await waitFor(() => expect(heart).toHaveAttribute('aria-pressed', 'true'));
    refuse();
    expect(await screen.findByText(new RegExp(en.favorites.addFailed))).toBeInTheDocument();
    await waitFor(() => expect(heart).toHaveAttribute('aria-pressed', 'false'));
  });

  it('keeps a saved one pressed and takes it off', async () => {
    const user = userEvent.setup();
    const saved = new Set(['cm1abcdefg']);
    const api = fakeApi({
      ...meRoute(testUser()),
      // The API remembers: after the DELETE the ids are empty.
      'GET /api/v1/me/favorites/ids': () => ({ status: 200, body: { ids: [...saved] } }),
      'DELETE /api/v1/me/favorites/cm1abcdefg': () => {
        saved.delete('cm1abcdefg');
        return { status: 204 };
      },
    });
    renderWithSession(<ListingCard item={catalogItem()} />, { client: api.client });
    const heart = await screen.findByRole('button', { name: 'Remove “Cordless drill” from favourites' });
    await waitFor(() => expect(heart).toBeEnabled());
    await user.click(heart);
    await waitFor(() => expect(heart).toHaveAttribute('aria-pressed', 'false'));
    expect(api.calls.some((call) => call.method === 'DELETE')).toBe(true);
  });

  it('is the photo with its text below, no tilted sticker badge (v16)', () => {
    const api = fakeApi(meRoute(null));
    const { container } = renderWithSession(
      <ListingCard item={catalogItem({ weeklyDiscountPercent: 10 })} />,
      { client: api.client, hasSession: false },
    );
    const badge = screen.getByText(en.catalog.card.weekly.replace('{percent}', '10'));
    expect(badge.className).not.toMatch(/sticker|rotate/);
    expect(container.querySelector('[class*="perspective"]')).toBeNull(); // no tilting card
  });

  it('marks an example listing, and only that one (owner, 2026-11-16)', () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ListingCard item={catalogItem({ demo: true })} />, { client, hasSession: false });
    expect(screen.getByText(en.catalog.card.demo)).toBeInTheDocument();
  });

  it('shows no mark on a real listing', () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<ListingCard item={catalogItem()} />, { client, hasSession: false });
    expect(screen.queryByText(en.catalog.card.demo)).toBeNull();
  });
});
