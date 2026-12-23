'use client';

import { useTranslations } from 'next-intl';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { CONTACT_EMAIL } from '@/lib/site';
import { CookieSettingsButton } from '@/components/analytics/ConsentBanner';
import { GA_ID } from '@/lib/analytics/consent';

const SERVICE_LINKS = [
  ['howItWorks', '/how-it-works'],
  ['faq', '/faq'],
] as const;

const DOCUMENT_LINKS = [
  ['terms', '/terms'],
  ['privacy', '/privacy'],
  ['cookies', '/cookies'],
] as const;

const LINK =
  'inline-flex min-h-11 sm:min-h-10 items-center rounded-pill text-sm font-bold text-ink/75 underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline';

/**
 * The bottom of every page (v16; owner, 2026-11-29: centred, nothing the header already has). On the
 * centre axis: the contact address, the service pages in the display face (no lending link: the header's
 * "Lend an item" is the way, owner), the documents and the cookie settings in one quiet row, then the
 * wordmark across the width as the sign-off and the year. What is Yoyo is part of the home, so it has
 * no link here; the language is always the header's (and the account sheet's on a phone).
 */
export function SiteFooter() {
  const t = useTranslations('footer');

  return (
    <footer data-site-footer className="border-ink/15 bg-canvas text-ink overflow-x-clip border-t">
      <div
        data-footer-body=""
        className="page flex flex-col items-center gap-8 pt-8 pb-6 text-center max-sm:items-start max-sm:gap-5 max-sm:text-left sm:pt-24"
      >
        {/* The contact address, always shown, no form; no "Before you write" line over it any more (owner,
            2026-12-18; the FAQ page keeps its own at its foot). */}
        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="group font-display text-display-m leading-none font-black break-all uppercase max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
        >
          <span className="relative pb-1 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-center after:scale-x-0 after:bg-current after:transition-transform after:duration-500 after:ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:after:scale-x-100">
            {CONTACT_EMAIL}
          </span>
        </a>
        <nav aria-label={t('pagesLabel')} className="flex flex-col items-center gap-4 max-sm:items-start">
          <ul className="m-0 flex list-none flex-wrap justify-center gap-x-8 gap-y-1 p-0 max-sm:flex-col">
            {SERVICE_LINKS.map(([key, href]) => (
              <li key={key}>
                <TransitionLink
                  href={href}
                  className="font-display text-display-s inline-flex min-h-11 items-center leading-none font-black uppercase transition-opacity duration-200 hover:opacity-70 sm:min-h-10"
                >
                  {t(`links.${key}`)}
                </TransitionLink>
              </li>
            ))}
          </ul>
          <ul className="m-0 flex list-none flex-wrap items-center justify-center gap-x-6 gap-y-1 p-0 max-sm:justify-start">
            {DOCUMENT_LINKS.map(([key, href]) => (
              <li key={key}>
                <TransitionLink href={href} className={LINK}>
                  {t(`links.${key}`)}
                </TransitionLink>
              </li>
            ))}
            {GA_ID && (
              <li>
                <CookieSettingsButton gaId={GA_ID} className={LINK} />
              </li>
            )}
          </ul>
        </nav>
      </div>
      {/* The sign-off: only the top half of the wordmark shows, cut off by the bottom bar below it (owner, 2026-11-14). */}
      <div className="page @container mt-6">
        <div className="h-[21cqw] overflow-hidden">
          <p
            data-footer-wordmark
            aria-hidden="true"
            className="font-display pointer-events-none m-0 pt-[0.04em] text-center text-[59cqw] leading-[0.72] font-black tracking-[-0.02em] uppercase select-none"
          >
            YOYO
          </p>
        </div>
      </div>
      <div className="border-ink/15 border-t">
        <div className="page flex justify-center py-5 max-sm:justify-start">
          <p className="text-ink/75 m-0 text-center text-sm font-medium max-sm:text-left">
            {t('copyright', { year: new Date().getFullYear() })}
          </p>
        </div>
      </div>
    </footer>
  );
}
