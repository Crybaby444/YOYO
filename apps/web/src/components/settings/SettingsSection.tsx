import type { ReactNode } from 'react';
import { Sheet } from '@/components/ui/Sheet';

/**
 * One group of a settings page: a quiet label (`type-label`) and an optional line on what the
 * group is for, above one quiet sheet. The page's h1 is the only heavy heading; a group is named, not shouted.
 * With `rows` the sheet is a list of `SettingsRow`s between hairlines; otherwise it pads its content (a form).
 * The sheet is a size container, so a form inside lays its fields side by side when it is wide.
 */
export function SettingsSection({
  title,
  intro,
  rows = false,
  tone = 'quiet',
  id,
  children,
}: {
  /** The group's name; leave it out when the page's h1 already names the only group. */
  title?: string;
  intro?: string;
  rows?: boolean;
  /** `danger`: the warning edge, for the one group that cannot be undone (deleting the account). */
  tone?: 'quiet' | 'danger';
  /** An anchor to the group (`/settings/account#identity`). */
  id?: string;
  children: ReactNode;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={title ? headingId : undefined}
      className="flex scroll-mt-28 flex-col gap-3"
    >
      {(title || intro) && (
        <header className="flex flex-col gap-1.5 sm:px-1">
          {title && (
            <h2 id={headingId} className="type-label text-ink/80">
              {title}
            </h2>
          )}
          {intro && <p className="text-ink/70 max-w-read text-sm leading-relaxed">{intro}</p>}
        </header>
      )}
      {rows ? (
        // Not overflow-hidden: a row's open list (the language Select) must reach past the sheet's edge. The
        // first and last link rows round their own hover fill instead.
        <Sheet as="div" tone={tone} pad="none">
          <ul className="divide-ink/10 [&>li:first-child>a]:rounded-t-media [&>li:last-child>a]:rounded-b-media divide-y">
            {children}
          </ul>
        </Sheet>
      ) : (
        <Sheet as="div" tone={tone} className="@container flex flex-col gap-5">
          {children}
        </Sheet>
      )}
    </section>
  );
}
