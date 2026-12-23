import type { ReactNode } from 'react';

/** The catalog did not load: one look for the search page (drawn on the server) and the category pages. */
export function CatalogError({ title, body, action }: { title: string; body: string; action: ReactNode }) {
  return (
    <main className="page flex flex-col items-center gap-4 py-20 text-center">
      <h1 className="type-title [overflow-wrap:anywhere] hyphens-auto">{title}</h1>
      <p className="max-w-lead">{body}</p>
      {action}
    </main>
  );
}
