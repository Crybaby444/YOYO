import type { Locale } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { describeOperator } from '@/content/legal/operator';
import type { Block, LegalDoc } from '@/content/legal/types';
import { sinceDayLabel } from '@/lib/month-label';
import { PageBanner } from './PageBanner';

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
const LINK_CLASS = 'font-bold underline underline-offset-4';

/**
 * Text with `[label](target)` links: a site path becomes a link in the page language, `mailto:` and
 * `https:` stay as they are (other sites get rel=noopener, same tab). No HTML is ever injected.
 */
function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const [whole, label, target] = match as unknown as [string, string, string];
    parts.push(text.slice(last, match.index));
    if (target.startsWith('/')) {
      parts.push(
        <TransitionLink key={match.index} href={target} className={LINK_CLASS}>
          {label}
        </TransitionLink>,
      );
    } else {
      const external = target.startsWith('http');
      parts.push(
        <a
          key={match.index}
          href={target}
          className={LINK_CLASS}
          {...(external ? { rel: 'noopener noreferrer' } : {})}
        >
          {label}
        </a>,
      );
    }
    last = match.index + whole.length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

function BlockView({
  block,
  fill,
  section,
}: {
  block: Block;
  fill: (text: string) => string;
  /** The heading of the section the block is in: it makes each table's name unique on the page. */
  section: string;
}) {
  if ('p' in block) {
    return (
      <p className="leading-relaxed">
        <Inline text={fill(block.p)} />
      </p>
    );
  }
  if ('list' in block) {
    return (
      <ul className="flex list-disc flex-col gap-2 pl-6 leading-relaxed marker:text-current">
        {block.list.map((item) => (
          <li key={item}>
            <Inline text={fill(item)} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    // On a phone a row is a stack (the first cell in bold, the others under it), so nothing is read by scrolling
    // sideways; the roles say it is still a table, which `display: block` hides from a screen reader.
    // From 640px it is a plain table; one too wide for its box scrolls inside it, never the page, and the box takes
    // the keyboard focus (and has a name). The name starts with the section's heading: two tables with the same
    // columns (the cookie list) must not be two landmarks with one name.
    <div
      role="region"
      aria-label={`${section}: ${block.table.head.join(', ')}`}
      tabIndex={0}
      className="border-ink/15 rounded-media overflow-x-auto border"
    >
      <table
        role="table"
        className="w-full border-collapse text-left text-base leading-relaxed max-sm:block sm:min-w-[34rem]"
      >
        <thead role="rowgroup" className="max-sm:sr-only">
          <tr role="row">
            {block.table.head.map((cell) => (
              <th
                key={cell}
                role="columnheader"
                scope="col"
                className="border-ink type-caption border-b px-4 py-3"
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-sm:block">
          {block.table.rows.map((row) => (
            <tr
              key={row.join('|')}
              role="row"
              className="border-ink/15 border-b last:border-b-0 max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:px-4 max-sm:py-3"
            >
              {row.map((cell, index) => (
                <td
                  key={index}
                  role="cell"
                  className={`align-top max-sm:[overflow-wrap:anywhere] sm:px-4 sm:py-3 ${index === 0 ? 'font-bold' : ''}`}
                >
                  {/* With three columns the stack needs their names; with two the pair speaks for itself. */}
                  {index > 0 && row.length > 2 && (
                    <span aria-hidden="true" className="type-caption mr-2 sm:hidden">
                      {block.table.head[index]}
                    </span>
                  )}
                  <Inline text={fill(cell)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A legal document: calm banner, the date it takes effect, a short summary, contents and sections. */
export function LegalDocument({ doc, effective }: { doc: LegalDoc; effective: string }) {
  const t = useTranslations('legal');
  const locale = useLocale() as Locale;
  const operator = describeOperator(locale);
  const fill = (text: string) => text.replaceAll('{operator}', operator);

  return (
    <main className="flex flex-1 flex-col">
      <PageBanner title={doc.title}>
        <p className="border-ink bg-surface rounded-pill type-caption self-center border px-3 py-1.5">
          {t('effective', { date: sinceDayLabel(effective, locale) })}
        </p>
      </PageBanner>

      <div className="bg-surface">
        {/* The contents and the text as one block on the centre axis: a line stays a comfortable length to read,
            and the page has no empty side (owner, 2026-11-29). */}
        <div className="page page-y layout-rail mx-auto max-w-[66rem]">
          <nav aria-label={t('contents')} className="lg:sticky lg:top-24 lg:self-start">
            <h2 className="type-caption text-ink/70 mb-3">{t('contents')}</h2>
            <ol className="flex flex-col gap-1">
              {doc.sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="rounded-pill hover:bg-ink/[0.06] ease-yoyo -mx-3 flex min-h-10 items-center px-3 text-base leading-snug transition-colors duration-150"
                  >
                    {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="flex max-w-[44rem] flex-col gap-12 text-base">
            <section
              aria-labelledby="summary"
              className="border-ink text-ink flex flex-col gap-3 border-t-2 pt-6"
            >
              <h2 id="summary" className="type-block">
                {t('summary')}
              </h2>
              <ul className="flex list-disc flex-col gap-2 pl-6 leading-relaxed">
                {doc.summary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="text-base leading-relaxed">{t('note')}</p>
            </section>

            {doc.sections.map((section) => (
              <section key={section.id} aria-labelledby={section.id} className="flex flex-col gap-4">
                <h2 id={section.id} className="text-display-s scroll-mt-6 leading-tight font-bold">
                  {section.heading}
                </h2>
                {section.blocks.map((block, index) => (
                  <BlockView key={index} block={block} fill={fill} section={section.heading} />
                ))}
              </section>
            ))}
          </article>
        </div>
      </div>
    </main>
  );
}
