import type { ReactNode } from 'react';

export type Step = {
  title: string;
  /** One quiet line under the title. */
  body?: ReactNode;
  /** Short facts under it, each on its own line (How it works: two per step). */
  facts?: readonly string[];
};

/**
 * Numbered steps (the listing's "How to rent", How it works): an ordered list, each step a big
 * display numeral on a hairline, its title and a quiet line. Two columns from the tablet width, four on a
 * laptop when there are four and the block itself is wide enough (the listing's column at 1024 is not: a
 * Russian word would break in the middle). Flat: type and hairlines on the page's ground. Texts come from the caller.
 */
export function Steps({
  items,
  label,
  headingLevel = 3,
}: {
  items: readonly Step[];
  /** What the list is, for screen readers (usually the heading above it). */
  label: string;
  headingLevel?: 2 | 3 | 4;
}) {
  const Heading = `h${headingLevel}` as const;
  const wide = items.length === 4 ? 'lg:@3xl:grid-cols-4' : items.length === 3 ? 'lg:grid-cols-3' : '';
  return (
    <div className="@container">
      <ol aria-label={label} className={`grid gap-x-6 gap-y-8 sm:grid-cols-2 ${wide}`}>
        {items.map((step, at) => (
          <li key={at} className="border-ink flex flex-col gap-2 border-t pt-4">
            <span
              data-step-number=""
              aria-hidden="true"
              className="font-display text-5xl leading-none font-black tabular-nums"
            >
              {at + 1}
            </span>
            <Heading className="mt-2 text-lg leading-snug font-bold">{step.title}</Heading>
            {step.body && <p className="text-ink/75 m-0 text-base leading-relaxed">{step.body}</p>}
            {step.facts && step.facts.length > 0 && (
              <ul className="text-ink/75 flex flex-col gap-1 text-sm">
                {step.facts.map((fact) => (
                  <li key={fact} className="flex gap-2">
                    <span aria-hidden="true" className="bg-ink mt-2 size-1 shrink-0 rounded-full" />
                    {fact}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
