'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

/**
 * A few words about the person, four lines at most until "More" is pressed; nothing without them. Your own
 * profile does not ask for them here (owner): it looks as others see it, and First steps asks.
 */
export function ProfileAbout({ about }: { about: string | null }) {
  return about ? <AboutText text={about} /> : null;
}

function AboutText({ text }: { text: string }) {
  const t = useTranslations('profile');
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  /** Whether four lines cut the text at this width. */
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || expanded || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setCut(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <div className="flex flex-col items-start">
      <p
        ref={ref}
        className={`max-w-[60ch] text-base leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line ${expanded ? '' : 'line-clamp-4'}`}
      >
        {text}
      </p>
      {(cut || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="text-ink/70 hover:text-ink min-h-8 text-sm font-semibold underline decoration-1 underline-offset-4"
        >
          {t(expanded ? 'aboutLess' : 'aboutMore')}
        </button>
      )}
    </div>
  );
}
