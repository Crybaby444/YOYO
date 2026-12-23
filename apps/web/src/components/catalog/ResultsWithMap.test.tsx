import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CatalogQuery, MapPin } from '@yoyo/shared';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute, type FakeRoutes } from '@/test/fake-api';
import { stubMatchMedia } from '@/test/match-media';
import { renderWithSession } from '@/test/render';
import type { ResultsMapProps } from './ResultsMap';
import { ResultsWithMap } from './ResultsWithMap';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/search',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

/**
 * Leaflet needs a real layout engine, so here the map is a stand-in that draws each cell it is given as a
 * button with the same props; the real map is checked in e2e (catalog-map.spec.ts).
 */
const mapProps: { current: ResultsMapProps | null } = { current: null };
vi.mock('./ResultsMap', () => ({
  default: function FakeMap(props: ResultsMapProps) {
    mapProps.current = props;
    return (
      <div role="region" aria-label={props.label}>
        {props.cells.map((cell) => (
          <button
            key={cell.key}
            type="button"
            aria-label={cell.name}
            data-active={props.active.includes(cell.key) ? '' : undefined}
            onMouseEnter={() => props.onHover([cell.key])}
            onMouseLeave={() => props.onHover(null)}
            onClick={() => props.onPick(cell.key)}
          >
            {cell.label}
          </button>
        ))}
      </div>
    );
  },
}));

const drill = catalogItem({ id: 'drill', title: 'Bosch drill', dailyCents: 900 });
const tent = catalogItem({ id: 'tent', title: 'Tent for four', dailyCents: 1200 });
const kayak = catalogItem({ id: 'kayak', title: 'Kayak', dailyCents: 2500 });
const saw = catalogItem({ id: 'saw', title: 'Circular saw', dailyCents: 1100 });

const pins: MapPin[] = [
  {
    lat: 56.955,
    lng: 24.105,
    count: 1,
    items: [{ id: 'drill', title: 'Bosch drill', dailyCents: 900, cover: null }],
  },
  {
    lat: 56.945,
    lng: 24.115,
    count: 3,
    items: [
      { id: 'saw', title: 'Circular saw', dailyCents: 1100, cover: null },
      { id: 'tent', title: 'Tent for four', dailyCents: 1200, cover: null },
      { id: 'kayak', title: 'Kayak', dailyCents: 2500, cover: null },
    ],
  },
];

const query: CatalogQuery = { page: 2, q: 'drill', country: 'LV' } as CatalogQuery;

function routes(extra: FakeRoutes = {}, truncated = false): FakeRoutes {
  return {
    ...meRoute(null),
    'GET /api/v1/catalog/map': { status: 200, body: { pins, total: 4, truncated } },
    'GET /api/v1/catalog/items': { status: 200, body: { items: [saw] } },
    ...extra,
  };
}

function desktop(matches: boolean, reduceMotion = false) {
  window.matchMedia = (media: string) =>
    ({
      matches: media.includes('prefers-reduced-motion')
        ? reduceMotion
        : media.includes('min-width: 1024px') && matches,
      media,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

function show(api = fakeApi(routes()), q: CatalogQuery = query) {
  // The page's server render hands the list a new query when the filters change.
  let setQuery: (next: CatalogQuery) => void = () => {};
  function Page() {
    const [current, set] = useState(q);
    setQuery = set;
    return (
      <ResultsWithMap
        items={[drill, tent, kayak]}
        query={current}
        status="3 found"
        footer={<nav aria-label="Pages" />}
      />
    );
  }
  const view = renderWithSession(<Page />, { client: api.client, hasSession: false });
  return { ...view, api, rerenderWith: (next: CatalogQuery) => act(() => setQuery(next)) };
}

const card = (title: string) => screen.getByRole('link', { name: new RegExp(title) }).closest('li')!;
const mapLabel = en.catalog.map.label;

describe('ResultsWithMap on a computer (T-101)', () => {
  beforeEach(() => {
    mapProps.current = null;
    desktop(true);
  });
  afterEach(() => stubMatchMedia(false));

  it('asks the map with the list’s query (no page) and draws a pill per cell: the price, or how many things', async () => {
    const { api } = show();
    const map = await screen.findByRole('region', { name: mapLabel });
    expect(within(map).getByRole('button', { name: /1 item here/ })).toHaveTextContent('€9');
    expect(within(map).getByRole('button', { name: /3 items here/ })).toHaveTextContent('3 things');
    const call = api.calls.find((c) => c.path === '/api/v1/catalog/map')!;
    expect(new URLSearchParams(call.query).get('q')).toBe('drill');
    expect(new URLSearchParams(call.query).get('country')).toBe('LV');
    expect(new URLSearchParams(call.query).has('page')).toBe(false);
  });

  it('keeps the list first and the map skippable', async () => {
    show();
    const map = await screen.findByRole('region', { name: mapLabel });
    const list = screen.getAllByRole('list')[0]!;
    expect(list.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const skip = screen.getByRole('link', { name: en.catalog.map.skip });
    const target = document.getElementById(skip.getAttribute('href')!.slice(1));
    expect(target).not.toBeNull();
  });

  it('lights the pin of a card under the pointer', async () => {
    show();
    const map = await screen.findByRole('region', { name: mapLabel });
    const pin = await within(map).findByRole('button', { name: /3 items here/ });
    expect(pin).not.toHaveAttribute('data-active');
    fireEvent.mouseEnter(card('Tent for four'));
    expect(pin).toHaveAttribute('data-active');
    fireEvent.mouseLeave(card('Tent for four'));
    expect(pin).not.toHaveAttribute('data-active');
  });

  it('lights the cards of a pin under the pointer', async () => {
    show();
    const map = await screen.findByRole('region', { name: mapLabel });
    fireEvent.mouseEnter(await within(map).findByRole('button', { name: /3 items here/ }));
    expect(card('Tent for four')).toHaveAttribute('data-map-active');
    expect(card('Kayak')).toHaveAttribute('data-map-active');
    expect(card('Bosch drill')).not.toHaveAttribute('data-map-active');
  });

  it('a merged pill (several spots too close at this zoom) lights the cards of all its spots', async () => {
    show();
    await screen.findByRole('button', { name: /3 items here/ });
    act(() => mapProps.current!.onHover(['56.955,24.105', '56.945,24.115']));
    for (const title of ['Bosch drill', 'Tent for four', 'Kayak'])
      expect(card(title)).toHaveAttribute('data-map-active');
    expect(mapProps.current!.active).toEqual(['56.955,24.105', '56.945,24.115']);
    expect(mapProps.current!.describeGroup(4, 900)).toEqual({
      label: '4 things',
      name: '4 items in this area, from €9 a day; closer look',
    });
  });

  it('narrows the list to a picked cell (asking only for the items it lacks) and "Show all" brings it back', async () => {
    const { api } = show();
    const map = await screen.findByRole('region', { name: mapLabel });
    await userEvent.click(await within(map).findByRole('button', { name: /3 items here/ }));
    expect(await screen.findByRole('link', { name: /Circular saw/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Tent for four/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Kayak/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Bosch drill/ })).toBeNull();
    expect(
      new URLSearchParams(api.calls.find((c) => c.path === '/api/v1/catalog/items')!.query).get('ids'),
    ).toBe('saw');
    expect(within(map).getByRole('button', { name: /3 items here/ })).toHaveAttribute('data-active');
    // Pages belong to the whole list, not to one spot.
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: en.catalog.map.showAll }));
    expect(screen.getByRole('link', { name: /Bosch drill/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Circular saw/ })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeInTheDocument();
  });

  it('says when a cell has more items than the map names', async () => {
    const crowded: MapPin[] = [{ ...pins[1]!, count: 9 }];
    show(
      fakeApi(
        routes({
          'GET /api/v1/catalog/map': { status: 200, body: { pins: crowded, total: 9, truncated: false } },
        }),
      ),
    );
    const map = await screen.findByRole('region', { name: mapLabel });
    await userEvent.click(await within(map).findByRole('button', { name: /9 items here/ }));
    expect(await screen.findByText('The 3 cheapest of 9 in this spot')).toBeInTheDocument();
  });

  it('follows the filters: a new query asks the map again and forgets the picked cell', async () => {
    const { api, rerenderWith } = show();
    const map = await screen.findByRole('region', { name: mapLabel });
    await userEvent.click(await within(map).findByRole('button', { name: /3 items here/ }));
    await screen.findByRole('button', { name: en.catalog.map.showAll });
    await rerenderWith({ ...query, priceMax: 2000 } as CatalogQuery);
    await waitFor(() =>
      expect(
        api.calls
          .filter((c) => c.path === '/api/v1/catalog/map')
          .map((c) => new URLSearchParams(c.query).get('priceMax')),
      ).toEqual([null, '2000']),
    );
    expect(screen.queryByRole('button', { name: en.catalog.map.showAll })).toBeNull();
  });

  it('says quietly when the map shows only the first items', async () => {
    show(fakeApi(routes({}, true)));
    expect(await screen.findByText(en.catalog.map.truncated)).toBeInTheDocument();
  });

  it('asks the map not to fly when the visitor wants less motion', async () => {
    desktop(true, true);
    show();
    await screen.findByRole('region', { name: mapLabel });
    expect(mapProps.current?.reducedMotion).toBe(true);
  });
  it('tones the tiles to the theme on screen', async () => {
    // The theme on screen is what <html data-theme> says (the theme switch pins it).
    document.documentElement.dataset['theme'] = 'dark';
    try {
      show();
      await screen.findByRole('region', { name: mapLabel });
      expect(mapProps.current?.tone).toBe('dark');
    } finally {
      delete document.documentElement.dataset['theme'];
    }
  });
});

describe('ResultsWithMap on a phone (T-101)', () => {
  beforeEach(() => desktop(false));
  afterEach(() => stubMatchMedia(false));

  it('shows the list only, and does not load the map until asked', async () => {
    const { api } = show();
    expect(screen.getByRole('button', { name: en.catalog.map.open })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: mapLabel })).toBeNull();
    await act(async () => {});
    expect(api.calls.some((c) => c.path === '/api/v1/catalog/map')).toBe(false);
  });

  it('opens the map full screen in a dialog; "List" and Escape close it', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: en.catalog.map.open }));
    const dialog = await screen.findByRole('dialog', { name: mapLabel });
    expect(await within(dialog).findByRole('region', { name: mapLabel })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: en.catalog.map.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: en.catalog.map.open })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: en.catalog.map.open }));
    const again = await screen.findByRole('dialog', { name: mapLabel });
    fireEvent(again, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a picked cell closes the sheet and shows its items in the list', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: en.catalog.map.open }));
    const dialog = await screen.findByRole('dialog', { name: mapLabel });
    await userEvent.click(await within(dialog).findByRole('button', { name: /1 item here/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: en.catalog.map.showAll })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Tent for four/ })).toBeNull();
  });
});
