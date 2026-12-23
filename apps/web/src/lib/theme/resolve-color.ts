/**
 * The resolved colour of a colour token (`--ink`, `--canvas`…) on an element, as `#rrggbb`.
 *
 * Tokens are written as `light-dark(<light>, <dark>)` (styles/tokens.css), so reading one with
 * `getPropertyValue('--ink')` returns that unresolved text, which canvas, WebGL and GSAP cannot use. A
 * hidden probe inside `scope` paints the token as its own colour; the browser resolves it against the
 * scope's colour scheme and gives back `rgb(…)`.
 *
 * `fallback` is returned when the token is missing or the browser gives nothing usable.
 */
export function resolveColor(
  name: `--${string}`,
  fallback: string,
  scope: Element = document.documentElement,
): string {
  const probe = document.createElement('span');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = `position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;color:var(${name})`;
  scope.appendChild(probe);
  try {
    return toHex(getComputedStyle(probe).color) ?? fallback;
  } finally {
    probe.remove();
  }
}

/** `rgb(r, g, b)` / `rgba(r, g, b, a)` / `#rrggbb` → `#rrggbb`; anything else → null. Alpha is dropped. */
export function toHex(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  const m = v.match(/^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return `#${[m[1], m[2], m[3]]
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(Number(n))))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
