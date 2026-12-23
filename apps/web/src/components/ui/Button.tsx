import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'ghost';
type Size = 'md' | 'lg';

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  /** Renders a locale-aware link styled as a button; it moves to the page with the page transition. */
  href?: string;
  /** Shows a spinner, marks the button busy and blocks clicks. */
  loading?: boolean;
};

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-pill border py-2 text-center font-bold tracking-[0.03em] uppercase select-none ' +
  'transition-[transform,background-color,color] duration-150 ease-yoyo ' +
  'hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.96] ' +
  'disabled:pointer-events-none disabled:opacity-55';

const VARIANTS: Record<Variant, string> = {
  // DESIGN.md: the single highest-priority action per screen is filled Carbon (white in dark mode).
  primary: 'border-cta bg-cta text-cta-fg',
  ghost: 'border-ink bg-surface text-ink hover:bg-ink/[0.06]',
};

const SIZES: Record<Size, string> = {
  // Under 360px the sides give back the 8px the page's gutter took: a row of two still fits.
  md: 'min-h-11 px-4 text-sm max-[359px]:px-3 sm:min-h-10',
  lg: 'min-h-12 px-6 text-base',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  href,
  loading = false,
  className = '',
  type = 'button',
  disabled,
  ...rest
}: ButtonProps) {
  const classes = `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`;

  if (href !== undefined) {
    return (
      <TransitionLink href={href} className={classes}>
        {children}
      </TransitionLink>
    );
  }

  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}
