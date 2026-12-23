'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { CatalogItem, CatalogQuery, MapPin } from '@yoyo/shared';
import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useReducedMotion } from '@/components/motion/hooks';
import { useTheme } from '@/components/theme/ThemeProvider';
import { cellKey, cellsByItem, cheapestCents, mapSearch } from '@/lib/catalog/map-cells';
import { formatEuros } from '@/lib/listings/money';
import { useHideOnScroll } from '@/lib/motion/use-hide-on-scroll';
import { useStandalone } from '@/lib/pwa/use-standalone';
import { useApiClient } from '@/lib/session/SessionProvider';
import { CardRow } from './CardRow';
import { ResultsRegion } from './CatalogShell';
import type { MapCell } from './ResultsMap';

/**
 * Leaflet (and its stylesheet) load only where a map is drawn: on a computer once the page runs, on a phone
 * when the map is opened. Until then a quiet box of the same size holds the place.
 */
const ResultsMap = dynamic(() => import('./ResultsMap'), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="bg-canvas size-full" />,
});

const DESKTOP = '(min-width: 1024px)';
/** The header's height from lg (SiteHeader), above the sticky filter bar. */
const HEADER_LG = 84;
/**
 * The list column starts this far under the filter bar (the page's top padding from 640px, `page-y`). The map
 * sticks at the same distance, so before any scroll it already stands where it sticks and its foot (zoom,
 * attribution) is on screen.
 */
const TOP_AIR = 48;
/** Air under the map, above the screen's bottom edge. */
const GAP = 16;

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia?.(DESKTOP);
  query?.addEventListener?.('change', onChange);
  return () => query?.removeEventListener?.('change', onChange);
}

/** From lg the map stands beside the list; false on the server and during hydration (CSS hides what is not). */
function useDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia?.(DESKTOP).matches === true,
    () => false,
  );
}

/** Where the sticky map starts: under the filter bar, and under the header while the header shows. */
function useMapTop(): number {
  const headerHidden = useHideOnScroll();
  const [bar, setBar] = useState(64);
  useEffect(() => {
    const element = document.querySelector<HTMLElement>('[data-filter-bar]');
    if (!element) return;
    const measure = () => setBar(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (headerHidden ? 0 : HEADER_LG) + bar + TOP_AIR;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Props = {
  items: CatalogItem[];
  /** The list's own query (with the country): the map is asked the same, without the page. */
  query: CatalogQuery;
  /** Above the list, in its column: the title and what goes with it. */
  head?: ReactNode;
  /** The results' count, read out when it changes. */
  status: string;
  /** Under the list: the pages. Hidden while one spot of the map is picked. */
  footer?: ReactNode;
  eager?: number;
  days?: number;
  dates?: { from: string; to: string };
  categories?: Readonly<Record<string, string>>;
};

/**
 * The results with their map. From lg: the list three across and, beside it, a
 * sticky map of the same search. The map only shows and points: a card under the pointer lights its pin, a
 * pin under the pointer lights its cards, and a picked pin narrows the list to that spot (here, in the
 * browser) until "Show all". Below lg the list is alone, with a floating "Map" pill that opens the map full
 * screen. The list always comes first; the map can be skipped.
 */
export function ResultsWithMap({
  items,
  query,
  head,
  status,
  footer,
  eager,
  days,
  dates,
  categories,
}: Props) {
  const t = useTranslations('catalog.map');
  const locale = useLocale();
  const client = useApiClient();
  const desktop = useDesktop();
  const reducedMotion = useReducedMotion();
  const { resolved: tone } = useTheme();
  const standalone = useStandalone();
  const top = useMapTop();
  const afterMap = useId();
  const [open, setOpen] = useState(false);

  const search = useMemo(() => mapSearch(query), [query]);
  const searchKey = JSON.stringify(search);
  const map = useQuery({
    queryKey: ['catalog-map', searchKey],
    queryFn: async () => {
      const { data } = await client.GET('/api/v1/catalog/map', { params: { query: search as never } });
      if (!data) throw new Error('map');
      return data;
    },
    enabled: desktop || open,
    placeholderData: keepPreviousData,
    staleTime: 20_000,
  });
  const pins = useMemo<MapPin[]>(() => map.data?.pins ?? [], [map.data]);

  // A picked spot belongs to the search it was picked in: new filters forget it.
  const [picked, setPicked] = useState<{ search: string; cell: string } | null>(null);
  const pickedCell = picked?.search === searchKey ? picked.cell : null;
  const [hoverItem, setHoverItem] = useState<string | null>(null);
  const [hoverCells, setHoverCells] = useState<string[] | null>(null);

  const byItem = useMemo(() => cellsByItem(pins), [pins]);
  const pickedPin = pickedCell ? pins.find((pin) => cellKey(pin) === pickedCell) : undefined;
  const cells = useMemo<MapCell[]>(
    () =>
      pins.map((pin) => {
        const price = formatEuros(cheapestCents(pin), locale);
        return {
          key: cellKey(pin),
          lat: pin.lat,
          lng: pin.lng,
          count: pin.count,
          cents: cheapestCents(pin),
          label: pin.count > 1 ? t('things', { count: pin.count }) : price,
          name: t('pinName', { count: pin.count, price }),
        };
      }),
    [pins, locale, t],
  );
  const itemCell = hoverItem ? byItem.get(hoverItem) : undefined;
  const active = useMemo(
    () => (pickedCell ? [pickedCell] : (hoverCells ?? (itemCell ? [itemCell] : []))),
    [pickedCell, hoverCells, itemCell],
  );
  const describeGroup = useCallback(
    (count: number, cents: number) => ({
      label: t('things', { count }),
      name: t('groupName', { count, price: formatEuros(cents, locale) }),
    }),
    [t, locale],
  );
  const highlighted = useMemo(
    () =>
      new Set(
        hoverCells ? [...byItem].filter(([, cell]) => hoverCells.includes(cell)).map(([id]) => id) : [],
      ),
    [byItem, hoverCells],
  );

  // A picked spot's items: those on this page as they are, the rest asked by id (the API's own "items").
  const pickedIds = useMemo(() => pickedPin?.items.map((item) => item.id) ?? [], [pickedPin]);
  const missing = pickedIds.filter((id) => !items.some((item) => item.id === id));
  const fetched = useQuery({
    queryKey: ['catalog-items', missing.join(',')],
    queryFn: async () => {
      const { data } = await client.GET('/api/v1/catalog/items', {
        params: { query: { ids: missing.join(',') } },
      });
      return data?.items ?? [];
    },
    enabled: missing.length > 0,
    staleTime: 20_000,
  });
  const shown = pickedPin
    ? pickedIds.flatMap((id) => {
        const item = items.find((one) => one.id === id) ?? fetched.data?.find((one) => one.id === id);
        return item ? [item] : [];
      })
    : items;

  const pick = (cell: string) => {
    setPicked({ search: searchKey, cell });
    setHoverCells(null);
    setOpen(false);
  };

  const truncated = map.data?.truncated === true;
  const mapView = (
    <ResultsMap
      cells={cells}
      active={active}
      label={t('label')}
      zoomLabels={{ in: t('zoomIn'), out: t('zoomOut') }}
      describeGroup={describeGroup}
      reducedMotion={reducedMotion}
      tone={tone}
      onHover={setHoverCells}
      onPick={pick}
    />
  );

  return (
    // Below lg the Map pill rides at the foot of the screen inside this box and stays at its end: it never
    // covers what follows the results (the category's facts, the footer), nor a filter's sheet (it is under
    // the filter bar). From lg the box is not there.
    <div className="flex flex-col gap-6 lg:contents">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_clamp(360px,38vw,560px)] lg:items-start lg:gap-x-8">
        <div className="flex min-w-0 flex-col gap-10 sm:gap-14">
          {head}
          <ResultsRegion status={status}>
            <div className="flex flex-col gap-10">
              <div className="flex flex-col gap-6">
                {pickedPin && (
                  <div data-map-picked="" className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <p className="m-0 text-base font-bold" role="status">
                      {pickedPin.count > pickedPin.items.length
                        ? t('pickedSome', { shown: pickedPin.items.length, count: pickedPin.count })
                        : t('picked', { count: pickedPin.count })}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPicked(null)}
                      className="rounded-pill border-ink hover:bg-ink/[0.06] ease-yoyo inline-flex min-h-11 items-center gap-2 border px-4 text-sm font-bold transition-[transform,background-color] duration-250 active:scale-95 sm:min-h-10"
                    >
                      {t('showAll')}
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className="size-3.5 fill-none stroke-current [stroke-width:2.4] [stroke-linecap:round]"
                      >
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </div>
                )}
                <CardRow
                  headingLevel={2}
                  items={shown}
                  columns={3}
                  eager={eager}
                  days={days}
                  dates={dates}
                  categories={categories}
                  onHover={setHoverItem}
                  highlighted={highlighted}
                />
              </div>
              {!pickedPin && footer}
            </div>
          </ResultsRegion>
        </div>

        {/* The map's column: on the ground, set off by a hairline, sticky under the filter bar. */}
        <div
          data-results-map=""
          className="sticky hidden flex-col gap-2 lg:flex"
          style={{ top, height: `calc(100dvh - ${top + GAP}px)` }}
        >
          <a
            href={`#${afterMap}`}
            className="rounded-pill bg-accent text-accent-fg sr-only absolute top-3 left-3 z-[1000] px-4 py-2 text-sm font-bold focus:not-sr-only"
          >
            {t('skip')}
          </a>
          {/* The map fills its frame, which would cut the focus ring: the frame wears it. */}
          <div className="border-ink/15 rounded-media has-[.leaflet-container:focus-visible]:outline-ink relative min-h-0 flex-1 overflow-hidden border has-[.leaflet-container:focus-visible]:outline-2 has-[.leaflet-container:focus-visible]:outline-offset-3">
            {desktop && mapView}
          </div>
          {truncated && desktop && <p className="text-ink/70 m-0 text-sm">{t('truncated')}</p>}
        </div>
      </div>
      <div id={afterMap} tabIndex={-1} className="outline-none" />

      {/* A phone: the list alone, and the map a tap away. */}
      {
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-map-open=""
          className={`rounded-pill bg-accent text-accent-fg ease-yoyo sticky z-10 inline-flex min-h-12 items-center gap-2 self-center px-6 text-sm font-bold tracking-[0.03em] uppercase transition-transform duration-150 active:scale-95 lg:hidden ${
            standalone
              ? 'bottom-[calc(max(10px,env(safe-area-inset-bottom))+76px)]'
              : 'bottom-[max(20px,env(safe-area-inset-bottom))]'
          }`}
        >
          <MapIcon />
          {t('open')}
        </button>
      }
      {open && !desktop && (
        <MapSheet label={t('label')} closeLabel={t('close')} onClose={() => setOpen(false)}>
          {mapView}
          {truncated && (
            <p className="bg-canvas border-ink/15 rounded-pill absolute top-4 left-1/2 z-[1000] m-0 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 border px-4 py-2 text-center text-xs">
              {t('truncated')}
            </p>
          )}
        </MapSheet>
      )}
    </div>
  );
}

/**
 * The phone's map, full screen on the native <dialog> (the page behind is inert): the focus starts on "List",
 * Tab stays inside, Escape and "List" close it, and the focus returns to the "Map" pill.
 */
function MapSheet({
  label,
  closeLabel,
  onClose,
  children,
}: {
  label: string;
  closeLabel: string;
  onClose(): void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    close.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      opener?.focus();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return;
    const all = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = all[0];
    const last = all.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={onKeyDown}
      className="bg-canvas text-ink fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 p-0 backdrop:bg-transparent"
    >
      <div className="relative size-full">{children}</div>
      <button
        ref={close}
        type="button"
        onClick={onClose}
        className="rounded-pill bg-accent text-accent-fg ease-yoyo fixed bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 z-[1000] inline-flex min-h-12 -translate-x-1/2 items-center gap-2 px-6 text-sm font-bold tracking-[0.03em] uppercase transition-transform duration-150 active:scale-95"
      >
        <ListIcon />
        {closeLabel}
      </button>
    </dialog>
  );
}

function MapIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4 shrink-0 fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d="M9 4.5 3.5 6.5v13l5.5-2 6 2 5.5-2v-13l-5.5 2-6-2Zm0 0v13m6-11v13" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4 shrink-0 fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
    </svg>
  );
}
