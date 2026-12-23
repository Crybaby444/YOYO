import Link from 'next/link';
import en from '../../messages/en.json';
import '@/styles/fonts';
import './globals.css';
import { displayFit } from '@/lib/display-fit';

// For paths the locale proxy does not handle (e.g. a missing file); shown in the default language.
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body className="bg-canvas text-ink min-h-dvh">
        <main className="page @container flex min-h-dvh flex-col items-center justify-center gap-6 py-16 text-center">
          <p
            aria-hidden="true"
            style={displayFit('404', { min: '3rem', max: '10rem' })}
            className="font-display text-display-fit leading-[0.8] font-black"
          >
            404
          </p>
          <h1 className="type-title [overflow-wrap:anywhere] hyphens-auto">{en.notFound.title}</h1>
          <p className="max-w-lead leading-relaxed">{en.notFound.body}</p>
          <Link
            href="/"
            className="rounded-pill bg-cta text-cta-fg inline-flex min-h-10 items-center px-5 text-sm font-bold tracking-[0.03em] uppercase"
          >
            {en.notFound.back}
          </Link>
        </main>
      </body>
    </html>
  );
}
