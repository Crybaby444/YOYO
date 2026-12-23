'use client';

import { useTranslations } from 'next-intl';
import { ThemeIcon } from './ThemeIcon';
import { useThemeChoice } from './use-theme-choice';

/**
 * The one theme control (owner, 2026-12-15): a button that flips the theme on screen. A person who has not
 * chosen sees the OS theme, so the first press always changes something; from then on the stored choice
 * (cookie, and the profile when signed in) wins over the OS.
 *
 * Its name says what a press does ("Switch to dark theme" while light is on) and the icon matches it
 * (moon / sun). No `aria-pressed`: a name that changes with the state and a pressed state together would
 * be read twice. The new theme grows out of the button as a circle (none with reduced motion).
 */
/** The bordered round button of the phone menu and Settings (44px target, flat: an `ink/15` edge, no fill). */
export const THEME_TOGGLE_ROUND =
  'border-ink/15 hover:border-ink/50 text-ink rounded-pill ease-yoyo focus-visible:outline-accent inline-grid size-11 shrink-0 place-items-center border transition-[border-color,transform] duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.94]';

export function ThemeToggle({
  className = '',
  iconClassName,
  'aria-describedby': describedBy,
}: {
  className?: string;
  iconClassName?: string;
  'aria-describedby'?: string;
}) {
  const t = useTranslations('theme');
  const { resolved, choose } = useThemeChoice();
  const next = resolved === 'dark' ? 'light' : 'dark';
  const name = next === 'dark' ? t('toDark') : t('toLight');

  return (
    <button
      type="button"
      aria-label={name}
      aria-describedby={describedBy}
      title={name}
      data-theme-toggle=""
      data-shows={resolved}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        choose(next, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
      }}
      className={className}
    >
      <ThemeIcon className={iconClassName} />
    </button>
  );
}
