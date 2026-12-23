import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { recallViewed, rememberViewed } from '@/lib/catalog/recently-viewed';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { RecentSlide } from './RecentSlide';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => localStorage.clear());

const visitor = () => ({ client: fakeApi(meRoute(null)).client, hasSession: false });
const slide = () => document.querySelector('[data-home-slide="recent"]') as HTMLElement;

describe('RecentSlide (this browser’s own row, after Near you)', () => {
  it('is not there while this browser has looked at nothing (what is new lives in Near you, T-116)', () => {
    renderWithSession(<RecentSlide />, visitor());
    expect(slide()).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('is a quiet row: a section’s heading, no full screen of its own, a hairline from the hero on the same ground', async () => {
    rememberViewed(catalogItem({ id: 'one', title: 'Tent' }));
    renderWithSession(<RecentSlide />, visitor());
    const heading = await screen.findByRole('heading', { level: 2, name: en.catalog.recent.title });
    expect(heading).toHaveClass('type-section');
    expect(slide().className).not.toMatch(/min-h-/);
    expect(slide()).toHaveClass('border-t');
    expect(slide().querySelector('.page')).toHaveClass('page-chapter');
  });

  it('shows the things this browser looked at, newest first, up to four; Clear empties it and the row goes', async () => {
    for (const title of ['Saw', 'Bike', 'Camera', 'Sup board', 'Speaker'])
      rememberViewed(catalogItem({ id: title, title }));
    renderWithSession(<RecentSlide />, visitor());
    expect(
      await screen.findByRole('heading', { level: 2, name: en.catalog.recent.title }),
    ).toBeInTheDocument();
    const titles = within(slide())
      .getAllByRole('listitem')
      .map((card) => card.textContent ?? '');
    expect(titles).toHaveLength(4);
    expect(titles[0]).toContain('Speaker');
    expect(titles.join(' ')).not.toContain('Saw');
    await userEvent.click(screen.getByRole('button', { name: en.catalog.recent.clear }));
    await waitFor(() => expect(slide()).toBeNull());
    expect(recallViewed()).toEqual([]);
  });

  // Owner, 2026-12-18 ("слишком отцентровано"): the home reads from the left, a short row too.
  it('starts a short row at the left edge, under its heading', async () => {
    rememberViewed(catalogItem({ id: 'one', title: 'Tent' }));
    renderWithSession(<RecentSlide />, visitor());
    await screen.findByRole('heading', { level: 2, name: en.catalog.recent.title });
    expect(within(slide()).getByRole('list')).toHaveClass('justify-start');
    expect(within(slide()).getByRole('list')).not.toHaveClass('justify-center');
  });

  it('drops remembered items that were removed since, and shows the others as they are now', async () => {
    rememberViewed(catalogItem({ id: 'gone', title: 'PlayStation 5 Pro' }));
    rememberViewed(catalogItem({ id: 'live', title: 'Tent', dailyCents: 1000 }));
    const api = fakeApi({
      ...meRoute(null),
      'GET /api/v1/catalog/items': {
        status: 200,
        body: { items: [catalogItem({ id: 'live', title: 'Tent for four', dailyCents: 1200 })] },
      },
    });
    renderWithSession(<RecentSlide />, { client: api.client, hasSession: false });
    expect(await screen.findByRole('link', { name: /Tent for four/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /PlayStation/ })).toBeNull();
    expect(api.calls.find((c) => c.path === '/api/v1/catalog/items')?.query).toBe('ids=live%2Cgone');
  });

  it('keeps what it remembers when the check cannot be made', async () => {
    rememberViewed(catalogItem({ id: 'a', title: 'Tent' }));
    const api = fakeApi({
      ...meRoute(null),
      'GET /api/v1/catalog/items': { status: 503, body: { error: { code: 'INTERNAL', message: 'x' } } },
    });
    renderWithSession(<RecentSlide />, { client: api.client, hasSession: false });
    expect(await screen.findByRole('link', { name: /Tent/ })).toBeInTheDocument();
  });
});
