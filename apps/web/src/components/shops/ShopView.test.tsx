import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { catalogItem } from '@/test/catalog';
import { apiError, fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ShopView } from './ShopView';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/shops/shop-1',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

describe('ShopView', () => {
  it('names the shop as the h1 and each item under it as an h2, with no level left out', async () => {
    const item = catalogItem();
    const { client } = fakeApi({
      ...meRoute(testUser()),
      'GET /api/v1/shops/shop-1': {
        status: 200,
        body: {
          shop: { id: 'shop-1', name: 'Workshop', about: '' },
          owner: { id: 'owner-1', name: 'Jānis', username: 'janis.ozols' },
          items: [item],
        },
      },
    });
    renderWithSession(<ShopView id="shop-1" />, { client });
    expect(await screen.findByRole('heading', { level: 1, name: /Workshop/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: item.title })).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 3 })).toEqual([]);
  });
});

describe('ShopView without a shop to show', () => {
  it('says the shop is not here only when the API says so', async () => {
    const { client } = fakeApi({ ...meRoute(null), 'GET /api/v1/shops/s1': apiError(404, 'NOT_FOUND') });
    renderWithSession(<ShopView id="s1" />, { client });
    expect(await screen.findByText(en.shops.notFound)).toBeVisible();
  });

  it('says something broke, with a way to try again, when the API is away', async () => {
    const { client } = fakeApi({ ...meRoute(null), 'GET /api/v1/shops/s1': apiError(500, 'INTERNAL') });
    renderWithSession(<ShopView id="s1" />, { client });
    expect(await screen.findByRole('button', { name: en.error.retry })).toBeVisible();
    expect(screen.getByText(en.error.title)).toBeVisible();
    expect(screen.queryByText(en.shops.notFound)).toBeNull();
  });
});
