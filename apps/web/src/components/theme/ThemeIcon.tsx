/**
 * The toggle's icon shows what a press does: a moon while the light theme is on screen, a sun while the
 * dark one is. Both glyphs are drawn and CSS picks one with `light-dark()`, which follows the page's
 * `color-scheme` (the pinned `data-theme`, else the OS). So the icon is right in the server HTML, before
 * hydration and with JavaScript off, and never disagrees with the page. Line icons in the type colour.
 */
export function ThemeIcon({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-theme-icon=""
      className={`shrink-0 ${className}`}
      fill="none"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        data-glyph="moon"
        className="[stroke:light-dark(currentColor,transparent)]"
        d="M12 3a6.5 6.5 0 0 0 9 9 9 9 0 1 1-9-9Z"
      />
      <g data-glyph="sun" className="[stroke:light-dark(transparent,currentColor)]">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
      </g>
    </svg>
  );
}
