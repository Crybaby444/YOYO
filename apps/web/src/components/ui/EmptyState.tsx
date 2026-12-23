import type { ReactNode } from 'react';
import { Sheet } from './Sheet';

type EmptyStateProps = {
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  /** The heading level in the page's outline (h2 by default). */
  headingLevel?: 2 | 3;
  /** Its own small mark instead of the empty tray (a line icon at 24 units, drawn in the accent). */
  icon?: ReactNode;
  className?: string;
};

/**
 * What an empty list shows: a quiet sheet like every other block (owner, 2026-11-26: no swinging yo-yo and
 * no poster-size title) that fills the width of its column, with little air inside (owner, 2026-11-29: "too
 * small in width", "too much empty space"). Where there is room (a container query, from 42rem) it lies across
 * the width: the small empty-tray mark, the title and one line on the left, the next step on the right; in a
 * narrow column or on a phone the same things stack on the centre axis.
 */
export function EmptyState({ title, body, action, headingLevel = 2, icon, className = '' }: EmptyStateProps) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  return (
    <Sheet data-empty-state="" className={`@container w-full ${className}`}>
      <div className="flex flex-col items-center gap-4 text-center @2xl:flex-row @2xl:gap-5 @2xl:text-left">
        <span
          aria-hidden="true"
          className="bg-canvas text-ink ring-ink rounded-tile grid size-12 shrink-0 place-items-center ring-[1.5px]"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6 fill-none stroke-current [stroke-width:1.6] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            {icon ?? (
              <>
                <path d="M4 13.5 6.2 6.6A2 2 0 0 1 8.1 5.2h7.8a2 2 0 0 1 1.9 1.4L20 13.5" />
                <path d="M4 13.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5h-4.5a1 1 0 0 0-.9.6l-.4.8a1 1 0 0 1-.9.6h-2.6a1 1 0 0 1-.9-.6l-.4-.8a1 1 0 0 0-.9-.6Z" />
              </>
            )}
          </svg>
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 @2xl:items-start">
          <Heading className="type-block m-0 [overflow-wrap:anywhere]">{title}</Heading>
          {body ? (
            <p className="text-ink/75 max-w-read m-0 text-sm leading-relaxed sm:text-base">{body}</p>
          ) : null}
        </div>
        {action ? (
          <div className="flex flex-wrap justify-center gap-2.5 @2xl:shrink-0 @2xl:justify-end">{action}</div>
        ) : null}
      </div>
    </Sheet>
  );
}
