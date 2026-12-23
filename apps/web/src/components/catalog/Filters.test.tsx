import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { SessionProvider } from '@/lib/session/SessionProvider';
import { fakeApi, meRoute } from '@/test/fake-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { parseCatalogParams } from '@/lib/catalog/params';

const replace = vi.fn();
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/search',
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

const { CatalogShell } = await import('./CatalogShell');
const { FilterBar } = await import('./Filters');

const f = en.catalog.filters;
const a = en.catalog.active;

const categories = [
  { key: 'tools', label: 'Tools', href: '/c/instrumenti', depth: 0 },
  { key: 'drills', label: 'Drills', href: '/c/urbjmasinas', depth: 1 },
  { key: 'cycling', label: 'Cycling', href: '/c/velo', depth: 0 },
];

function ui(query: string, extra: { category?: string } = {}) {
  return (
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Riga">
      <QueryClientProvider client={new QueryClient()}>
        <SessionProvider client={fakeApi(meRoute(null)).client} hasSession={() => false}>
          <CatalogShell>
            <FilterBar
              params={parseCatalogParams(new URLSearchParams(query))}
              cities={[
                { slug: 'riga', city: 'Rīga', count: 3 },
                { slug: 'jurmala', city: 'Jūrmala', count: 1 },
              ]}
              country="LV"
              today="2026-11-09"
              total={7}
              save={<button type="button">Alert</button>}
              categories={categories}
              districts={[
                { district: 'Centrs', slug: 'centrs', count: 4 },
                { district: 'Āgenskalns', slug: 'agenskalns', count: 2 },
              ]}
              {...extra}
            />
          </CatalogShell>
        </SessionProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

const bar = () => document.querySelector('[data-filter-bar]') as HTMLElement;
const pill = (name: string | RegExp) => within(bar()).getByRole('button', { name });

beforeEach(() => replace.mockClear());

describe('FilterBar (one place for everything that works on the results)', () => {
  it('lines up Dates, Price, Category and District as pills, then the sort on the right (T-100)', () => {
    render(ui('q=drill'));
    // Sticky under the header, on the page's ground with a hairline under it.
    expect(bar()).toHaveClass('sticky');
    const names = within(bar())
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(names.slice(0, 4)).toEqual([f.short.dates, f.short.price, f.category, f.district]);
    for (const name of [f.short.price, f.short.dates, f.category, f.district])
      expect(pill(name)).toHaveAttribute('aria-expanded', 'false');
    // The sort is a pill of the same bar, named with what it is: "Sort: Best match".
    expect(pill(`${en.catalog.sort.label}: ${en.catalog.sort.relevance}`)).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(within(bar()).getByRole('button', { name: 'Alert' })).toBeInTheDocument();
    // Nothing chosen: no "Reset all".
    expect(within(bar()).queryByRole('button', { name: a.resetAll })).toBeNull();
  });

  it('shows a chosen filter on its own pill (no separate row of chips), and its cross removes it', async () => {
    render(ui('q=drill&price_max=20&city=riga'));
    const price = pill(a.priceTo.replace('{max}', '20'));
    expect(price).toHaveAttribute('data-active');
    expect(pill('Rīga')).toHaveAttribute('data-active');
    expect(document.querySelector('[aria-label="' + a.label + '"]')).toBeNull();
    await userEvent.click(
      within(bar()).getByRole('button', {
        name: a.remove.replace('{filter}', a.priceTo.replace('{max}', '20')),
      }),
    );
    expect(replace).toHaveBeenLastCalledWith('/search?q=drill&city=riga', { scroll: false });
  });

  it('resets every filter but keeps the words', async () => {
    render(ui('q=drill&price_max=20&city=riga'));
    await userEvent.click(within(bar()).getByRole('button', { name: a.resetAll }));
    expect(replace).toHaveBeenLastCalledWith('/search?q=drill', { scroll: false });
  });

  it('opens a pill’s panel, and Escape closes it and gives the focus back to the pill', async () => {
    const user = userEvent.setup();
    render(ui(''));
    await user.click(pill(f.short.dates));
    expect(pill(f.short.dates)).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('dialog', { name: f.dates });
    expect(within(panel).getAllByRole('grid').length).toBeGreaterThan(0);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: f.dates })).toBeNull();
    expect(pill(f.short.dates)).toHaveFocus();
  });

  it('keeps the typed "to" price when the "from" price lands in the address', async () => {
    const user = userEvent.setup();
    const { rerender } = render(ui('q=drill'));
    await user.click(pill(f.short.price));
    const from = screen.getByLabelText(f.priceFrom);
    const to = screen.getByLabelText(f.priceTo);

    await user.type(from, '10');
    await user.click(to); // blur applies "from"
    expect(replace).toHaveBeenLastCalledWith('/search?q=drill&price_min=10', { scroll: false });
    await user.type(to, '20');

    // The navigation for "from" lands while "to" is being typed.
    rerender(ui('q=drill&price_min=10'));
    expect(screen.getByLabelText(f.priceTo)).toHaveValue('20');

    await user.type(screen.getByLabelText(f.priceTo), '{Enter}');
    expect(replace).toHaveBeenLastCalledWith('/search?q=drill&price_min=10&price_max=20', { scroll: false });
  });

  it('follows the address when a price is removed elsewhere', async () => {
    const user = userEvent.setup();
    const { rerender } = render(ui('price_min=10&price_max=20'));
    await user.click(pill(a.priceBetween.replace('{min}', '10').replace('{max}', '20')));
    rerender(ui('price_min=10'));
    expect(screen.getByLabelText(f.priceTo)).toHaveValue('');
    expect(screen.getByLabelText(f.priceFrom)).toHaveValue('10');
  });

  it('sorts from its own pill: the panel lists the orders and a pick applies it', async () => {
    const user = userEvent.setup();
    render(ui('q=drill'));
    await user.click(pill(`${en.catalog.sort.label}: ${en.catalog.sort.relevance}`));
    const panel = screen.getByRole('dialog', { name: en.catalog.sort.label });
    expect(within(panel).getByRole('button', { name: en.catalog.sort.relevance })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Moving through the orders with the keyboard does not apply one: only a press does.
    within(panel).getByRole('button', { name: en.catalog.sort.relevance }).focus();
    await user.keyboard('{Tab}');
    expect(replace).not.toHaveBeenCalled();
    await user.click(within(panel).getByRole('button', { name: en.catalog.sort.price_asc }));
    expect(replace).toHaveBeenLastCalledWith('/search?q=drill&sort=price_asc', { scroll: false });
    expect(screen.queryByRole('dialog', { name: en.catalog.sort.label })).toBeNull();
  });

  it('Category: the panel lists the categories; a pick opens its page with the other filters kept', async () => {
    const user = userEvent.setup();
    render(ui('q=drill&price_max=20&page=3'));
    await user.click(pill(f.category));
    const panel = screen.getByRole('dialog', { name: f.category });
    expect(within(panel).getByRole('button', { name: f.allCategories })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(panel).getByRole('button', { name: 'Drills' }));
    expect(replace).toHaveBeenLastCalledWith('/c/urbjmasinas?q=drill&price_max=20', { scroll: false });
  });

  it('Category: on a category page the pill names it, and its cross goes back to the search', async () => {
    render(ui('q=drill&city=riga', { category: 'drills' }));
    expect(pill('Drills')).toHaveAttribute('data-active');
    await userEvent.click(
      within(bar()).getByRole('button', { name: a.remove.replace('{filter}', 'Drills') }),
    );
    expect(replace).toHaveBeenLastCalledWith('/search?q=drill&city=riga', { scroll: false });
  });

  it('District: a district pick writes `district` and keeps the city; the pill names the district', async () => {
    const user = userEvent.setup();
    const { rerender } = render(ui('q=drill&city=riga'));
    expect(pill('Rīga')).toHaveAttribute('data-active');
    await user.click(pill('Rīga'));
    const panel = screen.getByRole('dialog', { name: f.district });
    await user.click(within(panel).getByRole('button', { name: /Centrs/ }));
    expect(replace).toHaveBeenLastCalledWith('/search?q=drill&city=riga&district=centrs', { scroll: false });
    rerender(ui('q=drill&city=riga&district=centrs'));
    expect(pill('Rīga · Centrs')).toHaveAttribute('data-active');
  });

  it('District: picking a city writes `city` and drops a district of the old one; the cross clears both', async () => {
    const user = userEvent.setup();
    render(ui('city=riga&district=centrs'));
    await user.click(pill('Rīga · Centrs'));
    const panel = screen.getByRole('dialog', { name: f.district });
    await user.click(within(panel).getByRole('button', { name: /Jūrmala/ }));
    expect(replace).toHaveBeenLastCalledWith('/search?city=jurmala', { scroll: false });
    await user.click(
      within(bar()).getByRole('button', { name: a.remove.replace('{filter}', 'Rīga · Centrs') }),
    );
    expect(replace).toHaveBeenLastCalledWith('/search', { scroll: false });
  });

  it('the sort says "Best match" when none is picked, with or without words', () => {
    render(ui(''));
    expect(pill(`${en.catalog.sort.label}: ${en.catalog.sort.relevance}`)).toBeInTheDocument();
  });
});
