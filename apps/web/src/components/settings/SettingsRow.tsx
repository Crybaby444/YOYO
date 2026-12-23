import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

const CHEVRON = (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="text-ink/60 size-5 shrink-0 fill-none stroke-current [stroke-width:1.8] transition-transform duration-200 [stroke-linecap:round] [stroke-linejoin:round] group-hover/row:translate-x-0.5"
  >
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/**
 * One row of a settings group ("forms as rows"): what it is on the left (an optional icon, a
 * title, one quiet line), the control on the right. Rows sit in a quiet sheet between hairlines (the group
 * is a `SettingsSection` with `rows`, a list that draws them). With `href` the whole row is a link that ends in a chevron, as on a phone's
 * settings list; a control (a switch, a button) goes in `children` and moves under the text in a narrow group
 * (the text keeps at least 14rem before the control wraps, so it never shrinks to a word a line).
 */
export function SettingsRow({
  title,
  description,
  icon,
  href,
  current,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  /** The row is a link to this page. */
  href?: string;
  /** The link is the page you are on. */
  current?: boolean;
  /** The row's control, on the right (under the text when the group is narrow). */
  children?: ReactNode;
}) {
  const text = (
    <span className="flex min-w-0 flex-1 basis-56 items-center gap-3.5">
      {icon && (
        <span
          aria-hidden="true"
          className="border-ink/15 text-ink rounded-tile grid size-10 shrink-0 place-items-center border"
        >
          {icon}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="leading-snug font-bold [overflow-wrap:anywhere]">{title}</span>
        {description && (
          <span className="text-ink/70 text-sm leading-snug [overflow-wrap:anywhere]">{description}</span>
        )}
      </span>
    </span>
  );

  if (href) {
    return (
      <li>
        <Link
          href={href}
          aria-current={current ? 'page' : undefined}
          className="group/row hover:bg-ink/[0.06] focus-visible:bg-ink/[0.06] flex min-h-16 items-center gap-3 px-4 py-3 transition-colors duration-150 sm:px-5"
        >
          {text}
          {CHEVRON}
        </Link>
      </li>
    );
  }

  return (
    <li className="@container flex min-h-16 flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
      {text}
      {children && <div className="flex max-w-full shrink-0 items-center gap-2">{children}</div>}
    </li>
  );
}
