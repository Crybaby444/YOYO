import type { ButtonHTMLAttributes, ReactNode } from 'react';

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> & {
  /** Required: an icon-only button must say what it does. */
  label: string;
  /**
   * `ink` (an ink outline) on the page: a calendar's arrows, the gallery, share. `quiet` (a 15% outline that
   * darkens on hover) for the controls of the frame: the header, the admin's corner (DESIGN.md "Controls").
   * `bare`: no outline of its own, for a control inside a group that has one (the header's preferences).
   */
  tone?: 'ink' | 'quiet' | 'bare';
  children: ReactNode;
};

const TONE = {
  ink: 'size-11 sm:size-10 border-ink bg-surface',
  quiet: 'size-11 sm:size-10 border-ink/15 hover:border-ink/50 bg-surface',
  bare: 'size-9 border-transparent bg-transparent hover:bg-ink/[0.06]',
} as const;

/** 40×40 circular button with a 1px outline, for icon-only actions. */
export function IconButton({
  label,
  children,
  className = '',
  type = 'button',
  tone = 'ink',
  ...rest
}: IconButtonProps) {
  return (
    <button
      title={label}
      {...rest}
      type={type}
      aria-label={label}
      className={`rounded-pill relative inline-grid place-items-center border ${TONE[tone]} text-ink ease-yoyo transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-55 ${className}`}
    >
      {children}
    </button>
  );
}
