import { useLocale } from 'next-intl';
import type { ReactNode } from 'react';
import { LetterRise } from '@/components/motion/LetterRise';
import { displayFit } from '@/lib/display-fit';

type PageBannerProps = {
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
};

/**
 * The banner at the top of a page to read (FAQ, terms, privacy, cookies): the title at the hero step of the
 * type scale (a reading page opens like a cover), a lead, and what belongs to the document (its date), on the
 * centre axis like every other page's head (owner, 2026-11-29); on a phone on the left edge.
 */
export function PageBanner({ title, lead, children }: PageBannerProps) {
  const locale = useLocale();
  return (
    <header className="bg-canvas border-ink/15 relative overflow-x-clip border-b">
      <div className="page page-y relative flex flex-col items-center gap-6 text-center max-sm:items-start max-sm:gap-4 max-sm:pb-10 max-sm:text-left">
        <div className="@container relative flex w-full justify-center max-sm:justify-start">
          {/* 16 figures wide, or as wide as the longest word: "КОНФИДЕНЦИАЛЬНОСТИ" alone is wider. */}
          <h1
            style={displayFit(title, { min: '2rem', max: 'var(--text-display-xl)', locale })}
            className="font-display text-display-fit relative z-10 max-w-[16ch] min-w-min leading-[0.82] font-black text-balance uppercase"
          >
            <LetterRise text={title} stagger={18} />
          </h1>
        </div>
        {lead && <p className="max-w-lead relative z-10 text-lg leading-relaxed sm:text-xl">{lead}</p>}
        {children}
      </div>
    </header>
  );
}
