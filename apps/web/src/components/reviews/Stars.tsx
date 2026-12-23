'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import { formatScore } from './format';

const STAR = 'M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z';

/** The star's own left edge and width in its 24-unit box: a part of a star is measured on the star, not the box. */
const STAR_X = 3.2;
const STAR_W = 17.6;

/**
 * A score out of 5 as five accent (ink) stars, filled to the decimal: 4.8 leaves a fifth of the last star open.
 * Read as "4.8 of 5", one image.
 */
export function Stars({
  value,
  size = 14,
  className = '',
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  const t = useTranslations('reviews');
  const uid = useId();
  const locale = useLocale();
  return (
    <span
      role="img"
      aria-label={t('stars', { rating: formatScore(value, locale) })}
      className={`inline-flex items-center gap-0.5 ${className}`}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.min(1, Math.max(0, value - (n - 1)));
        return (
          <svg
            key={n}
            viewBox="0 0 24 24"
            width={size}
            height={size}
            aria-hidden="true"
            className="text-accent shrink-0"
          >
            {fill > 0 && fill < 1 && (
              <clipPath id={`${uid}-part-${n}`}>
                <rect x="0" y="0" width={(STAR_X + STAR_W * fill).toFixed(2)} height="24" />
              </clipPath>
            )}
            <path d={STAR} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            {fill > 0 && (
              <path d={STAR} fill="currentColor" clipPath={fill < 1 ? `url(#${uid}-part-${n})` : undefined} />
            )}
          </svg>
        );
      })}
    </span>
  );
}
