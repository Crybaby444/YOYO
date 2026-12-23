import type { CatalogItem } from '@yoyo/shared';
import { ListingCard } from './ListingCard';

/** One card's width in a centred row with these side gaps (12px, 16px from 640px): two to a line, four from lg. */
export const CARD_CELL = 'w-[calc((100%-0.75rem)/2)] sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-3rem)/4)]';

/** Three from lg: the results beside the map column. */
export const CARD_CELL_3 = 'w-[calc((100%-0.75rem)/2)] sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]';

/**
 * Item cards on the centre axis: the page's card widths (two to a line on a phone, four from lg, or three
 * when `columns={3}`), and a short last line sits in the middle instead of at the left edge (owner,
 * 2026-11-29: centre the design). The results use it; the home's row starts at the left edge with its heading
 * (`align="start"`: the home is laid out from the left).
 */
export function CardRow({
  items,
  eager = 0,
  days,
  dates,
  columns = 4,
  categories,
  onHover,
  highlighted,
  align = 'center',
  headingLevel = 3,
}: {
  items: CatalogItem[];
  /** How many first cards load at once. */
  eager?: number;
  /** The days a search asks for: each card also says what the rent comes to. */
  days?: number;
  dates?: { from: string; to: string };
  /** Cards to a line from lg: 4, or 3 beside the results' map. */
  columns?: 3 | 4;
  /** Category names by id, for each card's meta line. */
  categories?: Readonly<Record<string, string>>;
  /** The results' map: a card under the pointer or the focus lights its pin. */
  onHover?: (id: string | null) => void;
  /** Cards whose pin is under the pointer on the map. */
  highlighted?: ReadonlySet<string>;
  /** Where a short last line sits from 640px: in the middle (the results) or at the left (the home's row); on a phone always at the left edge. */
  align?: 'center' | 'start';
  /** The cards' title level (ListingCard): 2 when the row comes straight under the page's h1. */
  headingLevel?: 2 | 3;
}) {
  const cell = columns === 3 ? CARD_CELL_3 : CARD_CELL;
  return (
    <ul
      data-columns={columns}
      className={`m-0 flex w-full list-none flex-wrap gap-x-3 gap-y-8 p-0 text-left sm:gap-x-4 ${align === 'center' ? 'sm:justify-center' : 'justify-start'}`}
    >
      {items.map((item, index) => (
        <li
          key={item.id}
          className={cell}
          data-map-active={highlighted?.has(item.id) ? '' : undefined}
          {...(onHover && {
            onMouseEnter: () => onHover(item.id),
            onMouseLeave: () => onHover(null),
            onFocus: () => onHover(item.id),
            onBlur: () => onHover(null),
          })}
        >
          <ListingCard
            headingLevel={headingLevel}
            item={item}
            eager={index < eager}
            days={days}
            dates={dates}
            category={item.categoryId ? categories?.[item.categoryId] : undefined}
            highlighted={highlighted?.has(item.id)}
          />
        </li>
      ))}
    </ul>
  );
}
