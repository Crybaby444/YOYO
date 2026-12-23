'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { LetterRise } from '@/components/motion/LetterRise';
import { displayFit } from '@/lib/display-fit';
import { Link } from '@/i18n/navigation';
import { AuthFrame } from './flow/AuthFrame';

type AuthCardProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Links under the card ("No account yet? Sign up"). */
  footer?: ReactNode;
  /**
   * Moves the focus to the title on mount. For a card that replaces another after an action ("check
   * your email" after sending the form): otherwise the focus falls to the page and a screen reader
   * says nothing about the outcome.
   */
  focusTitle?: boolean;
  /**
   * The password forms: inside the focused frame of the sign-in flow (no site header; ✕ leads to
   * `next`). The other account pages keep the site around them.
   */
  focused?: { next: string | null; aside?: ReactNode };
};

/**
 * The calm frame of the sign-in screens (v16): no card, a centred column on the paper — the mark on its
 * string, a big display title, the form under a hairline. Motion: the column rises in, the letters follow.
 */
export function AuthCard({ title, subtitle, children, footer, focusTitle = false, focused }: AuthCardProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  if (focused)
    return (
      <AuthFrame next={focused.next} aside={focused.aside} title={title} subtitle={subtitle} footer={footer}>
        {children}
      </AuthFrame>
    );

  return (
    <main className="page page-y flex flex-1 justify-center">
      <div className="flex w-full max-w-[30rem] flex-col gap-6">
        <section data-card-rise="" className="relative flex flex-col gap-7">
          <header className="@container flex flex-col items-center gap-3 text-center">
            <h1
              ref={titleRef}
              tabIndex={focusTitle ? -1 : undefined}
              style={displayFit(title, { min: '1.75rem', max: 'var(--text-display-l)' })}
              className="font-display text-display-fit leading-[0.88] font-black uppercase focus:outline-none"
            >
              <LetterRise text={title} stagger={18} />
            </h1>
            {subtitle && <p className="text-ink/75 max-w-[26em] text-base leading-relaxed">{subtitle}</p>}
          </header>
          <div aria-hidden="true" className="bg-ink/15 h-px" />
          {children}
        </section>
        {footer && <div className="flex flex-col items-center gap-2 text-center text-sm">{footer}</div>}
      </div>
    </main>
  );
}

/** An inline text link inside the auth screens: underlined, bold, with the focus ring. */
export const TEXT_LINK = 'font-bold underline underline-offset-4 decoration-1 hover:decoration-2 rounded-sm';

/**
 * The way back from a password form to the email code: beside the form on a computer, with one line on
 * why; above the title on a phone, where the stepper of the code flow stands.
 */
export function BackToCode({ href, label, note }: { href: string; label: string; note: string }) {
  return (
    <div className="flex flex-col gap-2 sm:max-lg:items-center">
      <Link
        href={href}
        className={`${TEXT_LINK} inline-flex min-h-11 items-center gap-2`}
        data-back-to-code=""
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-4 shrink-0 fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="M19 12H5m6-6-6 6 6 6" />
        </svg>
        {label}
      </Link>
      <p className="text-ink/60 hidden text-sm leading-snug lg:block">{note}</p>
    </div>
  );
}
