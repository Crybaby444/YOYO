import type { Page } from '@playwright/test';

/**
 * The one-ground walk (criterion 3); e2e/one-ground.spec.ts says the rule. Used by that spec
 * on every page and by theme-axe.spec.ts on the open states (menus, dialog, list, toast).
 */
export type Offence = { where: string; what: string; colour: string };

/** Every painted background on the page that is none of the allowed colours (see above). */
export async function offences(page: Page): Promise<Offence[]> {
  return page.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    pen.canvas.width = pen.canvas.height = 1;
    /** What a person sees: `colour` (any syntax: rgb, oklab, color-mix…) laid over `under`, as [r, g, b]. */
    const over = (colour: string, under: string): number[] => {
      pen.globalCompositeOperation = 'source-over';
      pen.fillStyle = under;
      pen.fillRect(0, 0, 1, 1);
      pen.fillStyle = colour;
      pen.fillRect(0, 0, 1, 1);
      return [...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    /** The alpha of a computed colour (`rgba(…, a)`, `oklab(… / a)`); 1 when it has none. */
    const alphaOf = (colour: string) => {
      if (colour === 'transparent') return 0;
      const m = colour.match(/\/\s*([\d.]+)\)$/) ?? colour.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/);
      return m ? Number(m[1]) : 1;
    };
    const token = (name: string) => {
      const probe = document.createElement('span');
      probe.style.cssText = `position:absolute;visibility:hidden;color:var(${name})`;
      document.body.appendChild(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    const ground = token('--canvas');
    const ink = token('--ink'); // = the accent
    const accent = token('--accent');
    const danger = token('--danger');
    const dim = token('--night-dim');
    const g = over(ground, ground);
    const near = (a: number[], b: number[]) => [0, 1, 2].every((i) => Math.abs(a[i]! - b[i]!) <= 2);
    /** `colour` at `alpha` over the ground, as a person sees it. */
    const mixed = (colour: string, alpha: number) => {
      const c = over(colour, ground);
      return [0, 1, 2].map((i) => Math.round(g[i]! + (c[i]! - g[i]!) * alpha));
    };
    /** Is `seen` (laid over the ground) the colour `base` at this alpha? */
    const is = (seen: number[], base: string, alpha: number) => near(seen, mixed(base, alpha));
    /**
     * A mark, not a ground: a dot, a knob or a bar with no text of its own (both sides ≤ 48 px, or one side
     * ≤ 4 px). It may be the type colour at any strength or the quiet third colour; nothing sits on it.
     */
    const mark = (el: Element, box: { width: number; height: number }, pseudo: string | null) =>
      (pseudo !== null || !el.textContent?.trim()) &&
      ((box.width <= 48 && box.height <= 48) || Math.min(box.width, box.height) <= 4);
    const allowed = (
      colour: string,
      el: Element,
      box: { width: number; height: number },
      pseudo: string | null,
    ) => {
      const alpha = alphaOf(colour);
      if (alpha === 0) return true;
      const seen = over(colour, ground);
      if (near(seen, g)) return true; // the ground (or a film of it)
      if (alpha >= 0.99 && near(seen, over(accent, ground))) return true; // the accent
      if (alpha <= 0.25 + 1e-6 && is(seen, ink, alpha)) return true; // a track, ink/NN ≤ 25
      if (is(seen, danger, alpha)) return true; // danger
      if (mark(el, box, pseudo) && (is(seen, ink, alpha) || is(seen, dim, alpha))) return true;
      return false;
    };

    const PHOTO = 'img, picture, video, canvas, iframe, .leaflet-container, .leaflet-container *';
    const visible = (el: Element) => {
      const box = el.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return false;
      const s = getComputedStyle(el);
      return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
    };
    const describe = (el: Element) => {
      const parts: string[] = [];
      for (let node: Element | null = el; node && parts.length < 4; node = node.parentElement) {
        const id = node.id ? `#${node.id}` : '';
        const data = [...node.attributes].find((a) => a.name.startsWith('data-'))?.name;
        const cls =
          typeof node.className === 'string' ? node.className.split(/\s+/).slice(0, 3).join('.') : '';
        parts.unshift(`${node.tagName.toLowerCase()}${id}${data ? `[${data}]` : ''}${cls ? `.${cls}` : ''}`);
        if (id) break;
      }
      return parts.join(' > ');
    };

    const found: { where: string; what: string; colour: string }[] = [];
    for (const el of document.querySelectorAll('body, body *')) {
      if (el.closest('[aria-hidden="true"][hidden], template, script, style')) continue;
      if (!visible(el) || el.matches(PHOTO)) continue;
      for (const pseudo of [null, '::before', '::after'] as const) {
        const s = getComputedStyle(el, pseudo);
        if (pseudo && (s.content === 'none' || s.content === 'normal' || s.display === 'none')) continue;
        if (/gradient\(/.test(s.backgroundImage)) {
          found.push({ where: describe(el) + (pseudo ?? ''), what: 'gradient', colour: s.backgroundImage });
          continue;
        }
        // A background image is a photo (a cover, an avatar): what it lies on does not show.
        if (/url\(/.test(s.backgroundImage)) continue;
        // A pseudo-element's own size (its computed width and height), not its host's.
        const box = pseudo
          ? { width: parseFloat(s.width) || 0, height: parseFloat(s.height) || 0 }
          : el.getBoundingClientRect();
        if (!allowed(s.backgroundColor, el, box, pseudo)) {
          found.push({ where: describe(el) + (pseudo ?? ''), what: 'background', colour: s.backgroundColor });
        }
      }
    }
    return found;
  });
}
