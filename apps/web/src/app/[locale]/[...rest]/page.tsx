import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { notFoundMetadata } from '@/lib/not-found-metadata';

type Props = { params: Promise<{ locale: string }> };

/** The 404's own title, not the home page's; never indexed. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return notFoundMetadata((await params).locale);
}

// Any path that matches no page (e.g. /de, /LV, which resolve to the default locale)
// renders the localized app/[locale]/not-found.tsx with a 404 status.
export default function CatchAllPage() {
  notFound();
}
