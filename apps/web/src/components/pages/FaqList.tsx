'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
  /** The way to the page where the answer's rule is told in full (`FAQ_LINKS`). */
  link?: { label: string; href: string };
};
export type FaqGroup = { id: string; title: string; items: FaqItem[] };

/** Opens the question the address points at (`/faq#deposit`) and brings it into view. */
function useOpenFromHash(root: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    function open() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const details = root.current?.querySelector<HTMLDetailsElement>(`details[id="${CSS.escape(id)}"]`);
      if (!details) return;
      details.open = true;
      details.scrollIntoView?.({ block: 'start' });
    }
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [root]);
}

/** The anchor of a group: apart from the questions' own (`#deposit` is a question, `#topic-disputes` a stage). */
const topicId = (group: string) => `topic-${group}`;

/** The group the reader is in: the last one whose heading has passed the upper part of the screen. */
function useCurrentTopic(ids: string[]) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const sections = ids
      .map((id) => document.getElementById(topicId(id)))
      .filter((section): section is HTMLElement => section !== null);
    const seen = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target.id, entry.isIntersecting);
        const first = sections.find((section) => seen.get(section.id));
        if (first) setCurrent(first.id.slice('topic-'.length));
      },
      { rootMargin: '-20% 0px -60% 0px' },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [ids]);
  return current;
}

/**
 * The stages of the FAQ as anchors: on a phone one row of hairline pills that scrolls sideways, from lg
 * a sticky column in the rail beside the questions, the stage being read filled with the accent.
 */
export function FaqTopics({ groups, label }: { groups: FaqGroup[]; label: string }) {
  const ids = useMemo(() => groups.map((group) => group.id), [groups]);
  const current = useCurrentTopic(ids);

  return (
    <nav id="topics" aria-label={label} className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
      <h2 className="type-caption text-ink/70 mb-3 max-lg:sr-only">{label}</h2>
      <ul className="-mx-5 flex snap-x scroll-px-5 [scrollbar-width:none] gap-2 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden">
        {groups.map((group) => {
          const active = current === group.id;
          return (
            <li key={group.id} className="shrink-0 snap-start">
              <a
                href={`#${topicId(group.id)}`}
                aria-current={active ? 'true' : undefined}
                className={`rounded-pill ease-yoyo flex min-h-11 items-center border px-4 text-sm font-bold whitespace-nowrap transition-colors duration-200 sm:min-h-10 lg:min-h-11 lg:border-transparent lg:text-base ${
                  active
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'border-ink/25 text-ink/80 hover:bg-ink/[0.06] hover:text-ink'
                }`}
              >
                {group.title}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Questions grouped by the stage of a deal, each a native <details>: works with the keyboard and without JavaScript,
 * and only one answer of a group is open at a time (`name`). The "+" turns into "×" (transform only).
 */
export function FaqList({
  groups,
  titled = true,
  headingLevel = 2,
}: {
  groups: FaqGroup[];
  /** Off when the page already names the list. */ titled?: boolean;
  /** The groups' headings: 3 under a page section's own heading (How it works). */
  headingLevel?: 2 | 3;
}) {
  const Heading = `h${headingLevel}` as const;
  const root = useRef<HTMLDivElement>(null);
  useOpenFromHash(root);

  return (
    <div ref={root} className="flex flex-col gap-10 sm:gap-14">
      {groups.map((group) => (
        <section
          key={group.id}
          id={topicId(group.id)}
          aria-labelledby={titled ? `group-${group.id}` : undefined}
          className="flex scroll-mt-24 flex-col gap-4"
        >
          {titled && (
            <Heading id={`group-${group.id}`} className="type-block">
              {group.title}
            </Heading>
          )}
          <div className="border-ink/15 flex flex-col border-t">
            {group.items.map((item) => (
              <details
                key={item.id}
                id={item.id}
                name={`faq-${group.id}`}
                className="group border-ink/15 text-ink scroll-mt-6 border-b open:[&>summary_svg]:rotate-45"
              >
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg leading-snug font-bold transition-[padding] duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)] hover:pl-1.5 sm:text-xl [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <span
                    aria-hidden="true"
                    className="border-ink/40 group-open:bg-ink group-open:text-canvas group-open:border-ink inline-grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-300"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="ease-yoyo size-5 transition-transform duration-250"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                </summary>
                <p className="text-ink/85 max-w-read pb-6 text-base leading-relaxed">
                  {item.answer}
                  {item.link && (
                    <>
                      {' '}
                      <Link
                        href={item.link.href}
                        className="text-ink decoration-ink/40 hover:decoration-ink font-bold underline underline-offset-4"
                      >
                        {item.link.label}
                      </Link>
                    </>
                  )}
                </p>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
