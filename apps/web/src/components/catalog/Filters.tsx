'use client';

import type { Country, PlacesResponse } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS } from '@/components/ui/inputs';
import { catalogSearch, filterCount, SORTS, type CatalogParams, type Sort } from '@/lib/catalog/params';
import type { Range } from '@/lib/catalog/range';
import { dateLocale, plainDates } from '@/lib/deals/dates';
import { utcDate } from '@/lib/listings/calendar';
import { useCatalogNavigation } from './CatalogShell';
import { useHideOnScroll } from '@/lib/motion/use-hide-on-scroll';
import { CityInput } from './CityInput';
import { RangeCalendar } from './RangeCalendar';

type FiltersProps = {
  params: CatalogParams;
  cities: PlacesResponse['cities'];
  /** The visitor's country: the city field suggests its cities. */
  country: Country;
  /** Today in Riga, `YYYY-MM-DD`: the first day the dates filter offers. */
  today: string;
  /** How many items the current filters find (the panels' button says it). */
  total: number;
  /** The categories the Category pill offers: roots, and under the page's root its subcategories. */
  categories?: CategoryChoice[];
  /** The page's category (its stable key), or none on the search. */
  category?: string;
  /** Districts with items, most first (the District pill). */
  districts?: PlacesResponse['districts'];
};

/** One line of the Category panel: `href` is the category page without the locale. */
export type CategoryChoice = { key: string; label: string; href: string; depth: number };

/** Where "All categories" goes: the search keeps every other filter. */
const SEARCH_PATH = '/search';

const euros = (value: string) =>
  value.trim() === '' ? undefined : /^\d{1,5}$/.test(value.trim()) ? Number(value.trim()) : Number.NaN;
/** A city's name: from the cities with items, else its slug written out. */
const cityName = (slug: string, cities: PlacesResponse['cities']) =>
  cities.find((c) => c.slug === slug)?.city ??
  slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** The page's own gutter from 640px (`page`), px. */
const GUTTER = 32;

/** Where a pill's panel stands: under its pill from 640px (kept on the page's edges), a bottom sheet below. */
function usePanelPlace(
  open: boolean,
  anchor: React.RefObject<HTMLElement | null>,
  panel: React.RefObject<HTMLElement | null>,
) {
  const [place, setPlace] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const pill = anchor.current;
      const box = panel.current;
      if (!pill || !box || !window.matchMedia('(min-width: 640px)').matches) return setPlace(null);
      const a = pill.getBoundingClientRect();
      const width = box.offsetWidth;
      const left = Math.min(
        Math.max(GUTTER, a.left + a.width / 2 - width / 2),
        window.innerWidth - width - GUTTER,
      );
      setPlace({ top: a.bottom + 8, left });
    };
    // Measured before the panel is painted, so it never shows in the wrong place first.
    measure();
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', later);
    window.addEventListener('scroll', later, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', later);
      window.removeEventListener('scroll', later);
    };
  }, [open, anchor, panel]);
  return place;
}

/**
 * One filter of the bar: a pill that opens its panel. Nothing chosen, it names the filter; something chosen,
 * it shows what (in the accent of a choice) and a cross that removes it — the value has one place, its pill
 * (owner, 2026-11-29: no separate row of chips). The panel is a non-modal dialog: under the pill on a computer,
 * a sheet from the bottom on a phone; Escape or a click outside closes it and the focus comes back.
 */
function FilterPill({
  label,
  title,
  value,
  onClear,
  clearLabel,
  fits = false,
  name,
  children,
}: {
  label: string;
  /** The pill's own accessible name, when its face alone does not say what it is (the sort). */
  name?: string;
  /** The panel's content is short and has a list of its own that may hang below it: no scrolling box. */
  fits?: boolean;
  /** The panel's name (the filter in full). */
  title: string;
  value?: string;
  onClear?(): void;
  clearLabel?: string;
  children(close: () => void): ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const place = usePanelPlace(open, button, panel);
  // Closing gives the focus back to the pill (Escape, a pick), not after a click elsewhere on the page.
  const [returns, setReturns] = useState(0);
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) setReturns((n) => n + 1);
  }, []);
  useEffect(() => {
    if (returns > 0) button.current?.focus();
  }, [returns]);

  useEffect(() => {
    if (!open) return;
    (panel.current?.querySelector<HTMLElement>('input, [data-autofocus]') ?? panel.current)?.focus({
      preventScroll: true,
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, close]);

  const active = value !== undefined;
  return (
    <div className="relative flex shrink-0 items-center">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        aria-label={name}
        data-active={active ? '' : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`rounded-pill ease-yoyo inline-flex min-h-11 items-center gap-2 border pl-4 text-sm font-semibold whitespace-nowrap transition-[background-color,border-color,transform] duration-200 active:scale-[0.97] sm:min-h-10 ${
          active ? 'border-accent bg-accent text-accent-fg pr-11' : 'bg-surface pr-3.5'
        } ${open ? 'border-ink ring-ink ring-1' : active ? '' : 'border-ink/20 hover:border-ink/60'}`}
      >
        {value ?? label}
        {!active && (
          <svg
            viewBox="0 0 12 12"
            aria-hidden="true"
            className={`size-2.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          >
            <path
              d="M2.5 4.5 6 8l3.5-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
      {active && onClear && (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={onClear}
          className="text-accent-fg hover:bg-accent-fg hover:text-accent absolute right-0 grid size-11 place-items-center rounded-full transition-colors duration-150 sm:right-1 sm:size-8"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
            <path
              d="m7 7 10 10M17 7 7 17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
      {open && (
        <>
          {/* On a phone the panel is a sheet over a dimmed page. */}
          <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/45 sm:hidden" />
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-label={title}
            tabIndex={-1}
            style={place ?? undefined}
            className={`border-ink/15 bg-canvas shadow-pop animate-pop-in rounded-t-float sm:rounded-media fixed inset-x-0 bottom-0 z-50 flex flex-col gap-4 border p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-left outline-none sm:inset-x-auto sm:bottom-auto sm:w-[22rem] sm:p-5 ${
              fits ? '' : 'max-h-[85dvh] overflow-y-auto sm:max-h-[min(36rem,80dvh)]'
            }`}
          >
            <span aria-hidden="true" className="bg-ink/20 mx-auto h-1.5 w-12 rounded-full sm:hidden" />
            <p className="type-label">{title}</p>
            {children(() => close())}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The order of the results: one choice of a few, applied when pressed (buttons, so moving through them with
 * the keyboard never applies one by itself). The current one is marked in the accent.
 */
function SortPanel({ params, done }: { params: CatalogParams; done(): void }) {
  const t = useTranslations('catalog.sort');
  const { navigate } = useCatalogNavigation();
  // No sort picked is "Best match": the words' relevance with a search, the newest first without one
  // (one label for the default). Without words "Newest" would repeat it, so it is not offered then.
  const current = params.sort ?? 'relevance';
  const orders = [
    'relevance',
    ...SORTS.filter((order) => order !== 'new' || params.q || params.sort === 'new'),
  ] as const;
  return (
    <ul className="border-ink/10 divide-ink/10 m-0 flex list-none flex-col divide-y border-y p-0">
      {orders.map((order) => (
        <li key={order}>
          <button
            type="button"
            aria-pressed={current === order}
            onClick={() => {
              if (current !== order)
                navigate(
                  catalogSearch(params, { sort: order === 'relevance' ? undefined : (order as Sort) }),
                );
              done();
            }}
            className={`flex min-h-11 w-full items-center justify-between gap-3 text-left text-base font-semibold transition-colors ${current === order ? 'text-accent' : 'hover:text-ink/70'}`}
          >
            {t(order)}
            {current === order && <Check />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The mark of the current choice in a panel's list. */
function Check() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A line of a panel's list: a choice applied when pressed, the current one in the accent with a tick. */
function Choice({
  current,
  onClick,
  children,
  aside,
  indent = false,
}: {
  current: boolean;
  onClick(): void;
  children: ReactNode;
  aside?: ReactNode;
  indent?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={current}
        onClick={onClick}
        className={`flex min-h-11 w-full items-center justify-between gap-3 text-left text-base font-semibold transition-colors ${indent ? 'pl-4' : ''} ${current ? 'text-accent' : 'hover:text-ink/70'}`}
      >
        <span className="truncate">{children}</span>
        {current ? <Check /> : aside}
      </button>
    </li>
  );
}

const LIST = 'border-ink/10 divide-ink/10 m-0 flex list-none flex-col divide-y border-y p-0';

/**
 * The category: "All categories", the roots, and under the page's root its subcategories. A pick opens
 * that category's page (the category lives in the address's path, not its query) with the other filters kept.
 */
function CategoryPanel({
  params,
  categories,
  category,
  done,
}: {
  params: CatalogParams;
  categories: CategoryChoice[];
  category?: string;
  done(): void;
}) {
  const t = useTranslations('catalog.filters');
  const { navigate } = useCatalogNavigation();
  const go = (path: string) => {
    navigate(catalogSearch(params, { page: 1 }), path);
    done();
  };
  return (
    <ul className={LIST}>
      <Choice current={category === undefined} onClick={() => (category ? go(SEARCH_PATH) : done())}>
        {t('allCategories')}
      </Choice>
      {categories.map((choice) => (
        <Choice
          key={choice.key}
          current={choice.key === category}
          indent={choice.depth > 0}
          onClick={() => (choice.key === category ? done() : go(choice.href))}
        >
          {choice.label}
        </Choice>
      ))}
    </ul>
  );
}

/** Price a day: from and to, applied when a field is left or Enter is pressed. */
function PricePanel({ params, total, done }: { params: CatalogParams; total: number; done(): void }) {
  const t = useTranslations('catalog.filters');
  const { navigate } = useCatalogNavigation();
  const errorId = useId();
  const [min, setMin] = useState(params.priceMin?.toString() ?? '');
  const [max, setMax] = useState(params.priceMax?.toString() ?? '');
  const [error, setError] = useState<string | undefined>();

  // The address changes from elsewhere too (the pill's cross, Back): the fields follow it during the render
  // (React's "adjusting state when a prop changes"). Only a field whose own value in the address changed is
  // reset: applying "from" on blur must not wipe what is already typed into "to" when that navigation lands.
  const fromAddress = { min: params.priceMin, max: params.priceMax };
  const [seen, setSeen] = useState(fromAddress);
  if (seen.min !== fromAddress.min || seen.max !== fromAddress.max) {
    setSeen(fromAddress);
    if (seen.min !== fromAddress.min) setMin(params.priceMin?.toString() ?? '');
    if (seen.max !== fromAddress.max) setMax(params.priceMax?.toString() ?? '');
  }

  function apply(): boolean {
    const from = euros(min);
    const to = euros(max);
    if (Number.isNaN(from) || Number.isNaN(to)) {
      setError(t('priceWhole'));
      return false;
    }
    if (from !== undefined && to !== undefined && to < from) {
      setError(t('priceOrder'));
      return false;
    }
    setError(undefined);
    if (from !== params.priceMin || to !== params.priceMax)
      navigate(catalogSearch(params, { priceMin: from, priceMax: to }));
    return true;
  }

  return (
    <>
      <fieldset className="grid grid-cols-2 gap-3" aria-describedby={error ? errorId : undefined}>
        <legend className="sr-only">{t('price')}</legend>
        {(
          [
            ['from', min, setMin],
            ['to', max, setMax],
          ] as const
        ).map(([which, value, set]) => (
          <Field key={which} label={t(which === 'from' ? 'priceFrom' : 'priceTo')} suffix="€">
            <input
              type="text"
              inputMode="numeric"
              value={value}
              aria-invalid={error ? true : undefined}
              onChange={(event) => set(event.target.value)}
              onBlur={apply}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  apply();
                }
              }}
              className={`${INPUT_CLASS} pr-10 tabular-nums`}
            />
          </Field>
        ))}
      </fieldset>
      {error && (
        <p id={errorId} role="alert" className="text-sm font-bold">
          {error}
        </p>
      )}
      <Button onClick={() => apply() && done()}>{t('show', { count: total })}</Button>
    </>
  );
}

/** Free on these days: one month at a time; the second day picked applies and closes. */
function DatesPanel({ params, today, done }: { params: CatalogParams; today: string; done(): void }) {
  const t = useTranslations('catalog.filters');
  const { navigate } = useCatalogNavigation();
  const [range, setRange] = useState<Range | null>(
    params.from && params.to ? { start: params.from, end: params.to } : null,
  );
  const dates = `${params.from}|${params.to}`;
  const [seen, setSeen] = useState(dates);
  if (seen !== dates) {
    setSeen(dates);
    setRange(params.from && params.to ? { start: params.from, end: params.to } : null);
  }
  return (
    <>
      <RangeCalendar
        value={range}
        today={today}
        twoMonths={false}
        onChange={(next) => {
          setRange(next);
          if (next.end !== null) {
            navigate(catalogSearch(params, { from: next.start, to: next.end }));
            done();
          }
        }}
      />
      {range && (
        <Button
          variant="ghost"
          className="self-start"
          onClick={() => {
            setRange(null);
            navigate(catalogSearch(params, { from: undefined, to: undefined }));
          }}
        >
          {t('clearDates')}
        </Button>
      )}
    </>
  );
}

/**
 * The place ("District", the city inside): a box that suggests any city of the visitor's country, the
 * cities with the most things as quick choices, then the districts with things. A city pick drops the
 * district (it may lie in another city); a district pick keeps the city. A pick applies and closes.
 */
function DistrictPanel({
  params,
  cities,
  districts,
  country,
  done,
}: {
  params: CatalogParams;
  cities: PlacesResponse['cities'];
  districts: PlacesResponse['districts'];
  country: Country;
  done(): void;
}) {
  const t = useTranslations('catalog.filters');
  const tc = useTranslations('market.search');
  const { navigate } = useCatalogNavigation();
  const id = useId();
  const chosen = params.city ? { slug: params.city, name: cityName(params.city, cities) } : null;
  const pickCity = (slug: string | undefined) => {
    if (slug !== params.city) navigate(catalogSearch(params, { city: slug, district: undefined }));
    if (slug) done();
  };
  const pickDistrict = (slug: string) => {
    if (slug !== params.district) navigate(catalogSearch(params, { district: slug }));
    done();
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="sr-only">
          {t('city')}
        </label>
        <div className="border-ink bg-surface rounded-pill flex min-h-12 items-center border px-5">
          <CityInput
            key={params.city ?? ''}
            id={id}
            country={country}
            value={chosen}
            onChange={(next) => pickCity(next?.slug)}
            className="text-base max-sm:min-h-11"
          />
        </div>
      </div>
      {cities.length > 0 && (
        <ul className={LIST} aria-label={t('city')}>
          {cities.slice(0, 4).map((c) => (
            <Choice
              key={c.slug}
              current={params.city === c.slug}
              onClick={() => pickCity(c.slug)}
              aside={<Count>{tc('cityCount', { count: c.count })}</Count>}
            >
              {c.city}
            </Choice>
          ))}
        </ul>
      )}
      {districts.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="type-label">{t('district')}</p>
          <ul className={LIST} aria-label={t('district')}>
            {districts.slice(0, 8).map((d) => (
              <Choice
                key={d.slug}
                current={params.district === d.slug}
                onClick={() => pickDistrict(d.slug)}
                aside={<Count>{tc('cityCount', { count: d.count })}</Count>}
              >
                {d.district}
              </Choice>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Count({ children }: { children: ReactNode }) {
  return <span className="text-ink/70 shrink-0 text-sm font-normal tabular-nums">{children}</span>;
}

/**
 * Everything that works on the results, in one bar under the header: Dates, Price,
 * Category and District as pills that open their panels, "Reset all" once something is chosen, and the sort
 * on the right. A chosen filter shows on its own pill (owner, 2026-11-29: one place for each thing). The bar
 * is sticky: under the header while the header shows, at the top of the screen when it hides on the way
 * down. On a phone it is one row that scrolls sideways; the panels open as sheets from the bottom.
 */
export function FilterBar({
  params,
  cities,
  country,
  today,
  total,
  save,
  categories = [],
  category,
  districts = [],
}: FiltersProps & { save?: ReactNode }) {
  const t = useTranslations('catalog');
  const ta = useTranslations('catalog.active');
  const locale = useLocale();
  const { navigate } = useCatalogNavigation();
  // The header hides on the way down (useHideOnScroll); the bar follows it with the same rule.
  const headerHidden = useHideOnScroll();
  const sort = params.sort ?? 'relevance';

  const price =
    params.priceMin !== undefined && params.priceMax !== undefined
      ? ta('priceBetween', { min: params.priceMin, max: params.priceMax })
      : params.priceMin !== undefined
        ? ta('priceFrom', { min: params.priceMin })
        : params.priceMax !== undefined
          ? ta('priceTo', { max: params.priceMax })
          : undefined;
  let dates: string | undefined;
  if (params.from && params.to) {
    const format = new Intl.DateTimeFormat(dateLocale(locale), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    dates = ta('dates', {
      dates: plainDates(
        params.from === params.to
          ? format.format(utcDate(params.from))
          : format.formatRange(utcDate(params.from), utcDate(params.to)),
      ),
    });
  }
  const districtName = params.district
    ? (districts.find((d) => d.slug === params.district)?.district ?? cityName(params.district, []))
    : undefined;
  const place =
    [params.city ? cityName(params.city, cities) : undefined, districtName].filter(Boolean).join(' · ') ||
    undefined;
  const categoryLabel = categories.find((c) => c.key === category)?.label;
  const reset = filterCount(params) > 0;

  return (
    <div
      data-filter-bar=""
      data-header-hidden={headerHidden ? '' : undefined}
      className="bg-canvas border-ink/15 sticky top-[72px] z-20 border-b transition-[top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] data-[header-hidden]:top-0 lg:top-[84px] lg:data-[header-hidden]:top-0"
    >
      {/* A phone scrolls the whole row sideways, the sort at its end; from 640px the sort keeps its place on
          the right and only the filters scroll if they must. */}
      <div className="page flex items-center gap-2 py-3 max-sm:[scrollbar-width:none] max-sm:overflow-x-auto max-sm:[&::-webkit-scrollbar]:hidden">
        <div className="-my-1 flex shrink-0 items-center gap-2 py-1 sm:min-w-0 sm:flex-1 sm:shrink sm:[scrollbar-width:none] sm:overflow-x-auto sm:[&::-webkit-scrollbar]:hidden">
          <FilterPill
            label={t('filters.short.dates')}
            title={t('filters.dates')}
            value={dates}
            clearLabel={dates && ta('remove', { filter: dates })}
            onClear={() => navigate(catalogSearch(params, { from: undefined, to: undefined }))}
          >
            {(done) => <DatesPanel params={params} today={today} done={done} />}
          </FilterPill>
          <FilterPill
            label={t('filters.short.price')}
            title={t('filters.price')}
            value={price}
            clearLabel={price && ta('remove', { filter: price })}
            onClear={() => navigate(catalogSearch(params, { priceMin: undefined, priceMax: undefined }))}
          >
            {(done) => <PricePanel params={params} total={total} done={done} />}
          </FilterPill>
          {categories.length > 0 && (
            <FilterPill
              label={t('filters.category')}
              title={t('filters.category')}
              value={categoryLabel}
              clearLabel={categoryLabel && ta('remove', { filter: categoryLabel })}
              onClear={() => navigate(catalogSearch(params, { page: 1 }), SEARCH_PATH)}
            >
              {(done) => (
                <CategoryPanel params={params} categories={categories} category={category} done={done} />
              )}
            </FilterPill>
          )}
          <FilterPill
            label={t('filters.district')}
            title={t('filters.district')}
            value={place}
            clearLabel={place && ta('remove', { filter: place })}
            onClear={() => navigate(catalogSearch(params, { city: undefined, district: undefined }))}
          >
            {(done) => (
              <DistrictPanel
                params={params}
                cities={cities}
                districts={districts}
                country={country}
                done={done}
              />
            )}
          </FilterPill>
          {save}
          {reset && (
            <button
              type="button"
              onClick={() =>
                navigate(catalogSearch({ page: 1, ...(params.q !== undefined && { q: params.q }) }))
              }
              className="text-ink/75 hover:text-ink rounded-pill inline-flex min-h-11 shrink-0 items-center px-3 text-sm font-bold whitespace-nowrap underline decoration-1 underline-offset-4 sm:min-h-10"
            >
              {ta('resetAll')}
            </button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span aria-hidden="true" className="text-ink/70 hidden text-sm lg:inline">
            {t('sort.label')}
          </span>
          <FilterPill
            label={t(`sort.${sort}`)}
            name={`${t('sort.label')}: ${t(`sort.${sort}`)}`}
            title={t('sort.label')}
            fits
          >
            {(done) => <SortPanel params={params} done={done} />}
          </FilterPill>
        </div>
      </div>
    </div>
  );
}
