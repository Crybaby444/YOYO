import type { Page } from '@playwright/test';
import en from '../../messages/en.json' with { type: 'json' };
import lv from '../../messages/lv.json' with { type: 'json' };
import ru from '../../messages/ru.json' with { type: 'json' };
import { fontsReady, overflows } from './layout';

/** The phone rules (DESIGN.md "Phone"), measured the same way on every page. */
export const EDGE = 20;
export const BAND = 96;
export const TARGET = 44;
export const PHONES = [
  [320, 640],
  [360, 800],
  [375, 667],
  [390, 844],
  [430, 932],
] as const;
/**
 * A phone as the browser knows it, for `test.use`. A phone's scroll bar lies over the page; a narrow window on Linux
 * or Windows keeps 15px free for its own (`scrollbar-gutter` in globals.css), so it is no phone to measure.
 */
export const PHONE = { isMobile: true, hasTouch: true } as const;
export const LANGUAGES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;

/** Everything of the phone rules that is broken on the screen as it stands, in words. */
export async function problems(page: Page): Promise<string[]> {
  await fontsReady(page);
  const wide = (await overflows(page)).map((o) => `overflow: ${o.what} ${o.scrollWidth} > ${o.clientWidth}`);
  const rest = await page.evaluate(
    ({ EDGE, BAND, TARGET, width }) => {
      const found: string[] = [];
      const name = (el: Element) =>
        `<${el.tagName.toLowerCase()}> "${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`;
      /** Inside a box kept for screen readers only (`max-lg:sr-only`: 1px, clipped). */
      const unseen = (el: Element) => {
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
          const box = up.getBoundingClientRect();
          if (box.width <= 1 && box.height <= 1 && getComputedStyle(up).overflow === 'hidden') return true;
        }
        return false;
      };
      const hidden = (el: Element) => {
        const style = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return (
          style.visibility === 'hidden' ||
          r.width <= 1 ||
          r.height <= 1 ||
          el.closest('.sr-only, dialog:not([open]), [hidden], [data-cursor], nextjs-portal') !== null ||
          unseen(el) ||
          (el.tagName !== 'SUMMARY' && el.closest('details:not([open])') !== null && !el.closest('summary'))
        );
      };
      /** Inside something that scrolls sideways itself, or runs to the screen's edges by design. */
      const own = (el: Element) => {
        // The map runs to the edges, its tiles past them.
        if (el.closest('[data-lend-card], [data-footer-wordmark], [data-hero-wordmark], .leaflet-container'))
          return true;
        for (let up: Element | null = el; up && up !== document.body; up = up.parentElement)
          if (/auto|scroll/.test(getComputedStyle(up).overflowX) && !up.matches('dialog')) return true;
        return false;
      };
      // An open menu, a dialog or a filter's sheet is all there is to use: the page behind it is inert or dimmed.
      const modal =
        document.querySelector('dialog[open]') ??
        document.querySelector('[data-filter-bar] [role="dialog"], main [role="menu"]');
      const roots = modal ? [modal] : [...document.querySelectorAll('main, [data-site-footer]')];

      // One left edge, the same room at the right: no text or control nearer to the screen's side.
      const spans: [number, number, Element][] = [];
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const el = node.nodeType === Node.TEXT_NODE ? node.parentElement! : (node as Element);
          if (hidden(el)) continue;
          let rects: DOMRect[] = [];
          if (node.nodeType === Node.TEXT_NODE) {
            if (!node.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            rects = [...range.getClientRects()];
          } else if (/^(IMG|SVG|INPUT|BUTTON|SELECT|TEXTAREA)$/i.test(el.tagName))
            rects = [el.getBoundingClientRect()];
          // A tile with a frame is something to see, with or without its photo.
          else if (el.matches('[data-no-photo]')) rects = [el.getBoundingClientRect()];
          // Text cut with an ellipsis shows no further than its box.
          const cut = el.closest('.truncate')?.getBoundingClientRect();
          for (const drawn of rects) {
            const left = Math.max(drawn.left, cut?.left ?? -Infinity);
            const right = Math.min(drawn.right, cut?.right ?? Infinity);
            const r = new DOMRect(left, drawn.top, right - left, drawn.height);
            if (r.width <= 1 || r.height <= 1) continue;
            // A control stuck to the screen's foot has its own place at the end of its box: that is where it counts.
            const stuck = el.closest('[data-map-open]');
            const rest = stuck
              ? stuck.parentElement!.getBoundingClientRect().bottom - stuck.getBoundingClientRect().bottom
              : 0;
            spans.push([r.top + rest + scrollY, r.bottom + rest + scrollY, el]);
            if (own(el)) continue;
            if (r.left < EDGE - 1 || r.right > width - EDGE + 1)
              found.push(
                `outside the ${EDGE}px sides: ${name(el)} ${Math.round(r.left)}–${Math.round(r.right)}`,
              );
          }
        }
      }
      const clamp = (el: Element) => {
        for (let up: Element | null = el; up && up !== document.body; up = up.parentElement)
          if (getComputedStyle(up).webkitLineClamp !== 'none') return up;
        return null;
      };
      // No word broken inside. A handle, an address or a code (a figure in it, or this spec's own marker) may break anywhere, and the
      // first screen's word stands in two lines by design.
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const el = node.parentElement!;
          if (hidden(el) || el.closest('[data-hero-wordmark]')) continue;
          for (const { 0: word, index } of (node.textContent ?? '').matchAll(/\S+/g)) {
            if (/[@\d]|^phone[a-z]{8}|^https?:/.test(word)) continue;
            let at = index;
            for (const piece of word.split(/(?<=[-‐‑–/])/)) {
              const range = document.createRange();
              range.setStart(node, at);
              range.setEnd(node, (at += piece.length));
              // The lines a clamped title does not show are not read.
              const shown = clamp(el)?.getBoundingClientRect().bottom ?? Infinity;
              const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.top < shown - 4);
              if (rects.some((r) => Math.abs(r.top - rects[0]!.top) > r.height / 2))
                found.push(`broken word: "${piece}" in ${name(el)}`);
            }
          }
        }
      }
      // No text printed over another (a sticky or floating control over the page is not text on text).
      const texts: { r: DOMRect; el: Element; layer: Element | null }[] = [];
      const floating = (el: Element) => {
        for (let up: Element | null = el; up && up !== document.body; up = up.parentElement)
          if (/fixed|sticky/.test(getComputedStyle(up).position)) return up;
        return null;
      };
      const faded = (el: Element) => {
        for (let up: Element | null = el; up && up !== document.body; up = up.parentElement)
          if (Number(getComputedStyle(up).opacity) < 0.1) return true;
        return false;
      };
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const el = node.parentElement!;
          if (
            !node.textContent?.trim() ||
            hidden(el) ||
            faded(el) ||
            el.closest('[data-hero-wordmark], [data-footer-wordmark]')
          )
            continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const drawn of range.getClientRects()) {
            // What its boxes cut off is not seen.
            const seen = { l: drawn.left, r: drawn.right, t: drawn.top, b: drawn.bottom };
            let scrolls = false; // Inside a row that scrolls: what is out of sight can be brought in.
            for (let up: Element | null = el; up && up !== document.body; up = up.parentElement) {
              const style = getComputedStyle(up);
              if (/auto|scroll/.test(style.overflowX)) scrolls = true;
              if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
              const box = up.getBoundingClientRect();
              seen.l = Math.max(seen.l, box.left);
              seen.r = Math.min(seen.r, box.right);
              seen.t = Math.max(seen.t, box.top);
              seen.b = Math.min(seen.b, box.bottom);
              // Letters cut by the edge of their box, with no ellipsis and no way to scroll to them.
              if (
                !scrolls &&
                /hidden|clip/.test(style.overflowX) &&
                style.textOverflow !== 'ellipsis' &&
                !up.matches('[data-title-count] *, [data-title-count]') &&
                !el.closest('.truncate') &&
                box.width > 1 &&
                (drawn.right > box.right + 1.5 || drawn.left < box.left - 1.5) &&
                drawn.left < box.right &&
                drawn.right > box.left
              )
                found.push(`cut text: ${name(el)}`);
            }
            // The line's box is taller than its letters: the middle half of it is where they surely are.
            const h = drawn.height / 4;
            const r = new DOMRect(seen.l, drawn.top + h, seen.r - seen.l, drawn.height - 2 * h);
            if (r.width > 1 && seen.b > seen.t) texts.push({ r, el, layer: floating(el) });
          }
        }
      }
      for (let i = 0; i < texts.length; i++)
        for (let j = i + 1; j < texts.length; j++) {
          const [a, b] = [texts[i]!, texts[j]!];
          if (a.el === b.el || a.layer !== b.layer) continue;
          const across = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const down = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (across > 1 && down > 1) found.push(`text over text: ${name(a.el)} and ${name(b.el)}`);
        }
      // A control is whole: a box that clips never cuts it (what a scroller holds can be brought in). Nor does a
      // round button over a picture touch the tags printed there.
      const clips = (el: Element) => {
        const r = el.getBoundingClientRect();
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
          const style = getComputedStyle(up);
          if (/auto|scroll/.test(style.overflowX + style.overflowY)) return false;
          if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
          const box = up.getBoundingClientRect();
          if (
            r.bottom > box.bottom + 1 ||
            r.top < box.top - 1 ||
            r.right > box.right + 1 ||
            r.left < box.left - 1
          )
            return true;
        }
        return false;
      };
      for (const root of roots)
        for (const el of root.querySelectorAll('button, input:not([type="hidden"]), textarea, select')) {
          if (hidden(el)) continue;
          if (clips(el)) found.push(`cut control: ${name(el)}`);
          const card = el.matches('button') ? el.closest('li, article, .group\\/card') : null;
          const r = el.getBoundingClientRect();
          for (const tag of card?.querySelectorAll('.rounded-pill') ?? []) {
            if (hidden(tag) || tag.contains(el) || el.contains(tag)) continue;
            if (tag.matches('a, button, input, select, textarea')) continue;
            const t = tag.getBoundingClientRect();
            const across = Math.min(r.right, t.right) - Math.max(r.left, t.left);
            const down = Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top);
            if (across > 0.5 && down > 0.5) found.push(`a button over a tag: ${name(el)} and ${name(tag)}`);
          }
        }
      // The words of a control stay inside it, its placeholder too.
      const pen = document.createElement('canvas').getContext('2d')!;
      for (const el of document.querySelectorAll<HTMLElement>('main button, main a, main input')) {
        if (hidden(el) || getComputedStyle(el).display === 'inline') continue;
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        if (el instanceof HTMLInputElement) {
          if (el.value || !el.placeholder) continue;
          const hint = getComputedStyle(el, '::placeholder');
          pen.font = `${hint.fontWeight} ${hint.fontSize} ${hint.fontFamily}`;
          pen.letterSpacing = hint.letterSpacing === 'normal' ? '0px' : hint.letterSpacing;
          const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          if (pen.measureText(el.placeholder).width > room + 1 && style.textOverflow !== 'ellipsis')
            found.push(`cut placeholder: "${el.placeholder}"`);
          continue;
        }
        if (parseFloat(style.borderLeftWidth) === 0) continue;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (hidden(node.parentElement!) || node.parentElement!.closest('.truncate')) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (r.width <= 1) continue;
            if (r.left < box.left - 0.5 || r.right > box.right + 0.5)
              found.push(`text runs out of its control: ${name(el)}`);
            // A label on two lines has air over and under it, as on one.
            const air = Math.min(r.top - box.top, box.bottom - r.bottom);
            if (air < 0.3 * parseFloat(style.fontSize)) found.push(`cramped label: ${name(el)}`);
          }
        }
      }
      // A tag whose words take two lines has air too; a dot or an icon stands beside its words, never on a line alone.
      for (const el of document.querySelectorAll<HTMLElement>(
        'main .rounded-pill, dialog[open] .rounded-pill',
      )) {
        if (hidden(el) || el.matches('a, button, input, select, textarea')) continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
        const box = el.getBoundingClientRect();
        const top = Math.min(...lines.map((r) => r.top));
        const bottom = Math.max(...lines.map((r) => r.bottom));
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (
          lines.some((r) => r.top - top > size) &&
          Math.min(top - box.top, box.bottom - bottom) < 0.3 * size
        )
          found.push(`cramped tag: ${name(el)}`);
      }
      for (const el of document.querySelectorAll<HTMLElement>('main *')) {
        if (getComputedStyle(el).flexWrap !== 'wrap' || hidden(el)) continue;
        for (const mark of el.children) {
          const words = mark.nextElementSibling;
          if (!words?.textContent?.trim() || mark.textContent?.trim() || hidden(mark) || hidden(words))
            continue;
          const [a, b] = [mark.getBoundingClientRect(), words.getBoundingClientRect()];
          if (a.width <= 24 && a.height <= 24 && b.top >= a.bottom - 1)
            found.push(`a mark alone: ${name(el)}`);
        }
      }
      // The page's own headings and the footer's lines start on the edge; so do the bar and the first screen's row.
      const starts = document.querySelectorAll(
        'main h1, main h2, main section > div > h3, [data-footer-body] a[href^="mailto"], [data-footer-body] ul > li:first-child > a',
      );
      for (const el of modal ? [] : starts) {
        // Not the first screen's word, a profile's name (beside or under its avatar) or a card's own title.
        if (hidden(el) || el.closest('#home-title, [data-profile-header], li, article, .rounded-media'))
          continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        const left = range.getClientRects()[0]?.left ?? el.getBoundingClientRect().left;
        if (Math.abs(left - EDGE) > 1) found.push(`off the left edge: ${name(el)} at ${Math.round(left)}`);
      }
      for (const el of document.querySelectorAll(
        '[data-header-capsule], [data-hero-actions], [data-profile-header], dialog[open]',
      )) {
        const r = el.getBoundingClientRect();
        // The results' map takes the whole screen.
        if (r.left === 0 && r.right === width && el.querySelector('.leaflet-container')) continue;
        if (Math.abs(r.left - EDGE) > 1 || Math.abs(r.right - (width - EDGE)) > 1)
          found.push(`not side to side: ${name(el)} ${Math.round(r.left)}–${Math.round(r.right)}`);
      }
      // What the bar holds stays inside it.
      const bar = document.querySelector('[data-header-capsule]')?.getBoundingClientRect();
      if (bar)
        for (const el of document.querySelectorAll('[data-header-capsule] a, [data-header-capsule] button')) {
          const r = el.getBoundingClientRect();
          if (r.width > 1 && r.right > bar.right - 4) found.push(`sticks out of the bar: ${name(el)}`);
        }

      // No empty band, from the header down (a hairline is not content).
      spans.sort((a, b) => a[0] - b[0]);
      const head = document.querySelector('[data-header-spacer], [data-auth-frame] > header');
      let reach =
        (modal ? modal.getBoundingClientRect().top : (head?.getBoundingClientRect().bottom ?? 0)) + scrollY;
      const short = document.documentElement.scrollHeight <= window.innerHeight;
      for (const [top, bottom, what] of spans) {
        // On a page shorter than the screen the footer stands at the screen's foot: the rest is not a band.
        if (short && what.closest('[data-site-footer]')) break;
        if (top - reach > BAND)
          found.push(
            `empty band of ${Math.round(top - reach)}px at ${Math.round(reach)}, over ${name(what)}`,
          );
        reach = Math.max(reach, bottom);
      }

      // Everything to tap: 44 × 44, felt by touching around its middle. Links inside a sentence are
      // exempt (WCAG 2.5.8 "inline"); a checkbox is as big as its label.
      const tappable = 'a[href], button, summary, input:not([type="hidden"]), select, textarea';
      for (const el of document.querySelectorAll<HTMLElement>(tappable)) {
        if (hidden(el) || (el as HTMLButtonElement).disabled) continue;
        if (el.closest('[data-skip-link], nextjs-portal') || (modal && !modal.contains(el))) continue;
        if (getComputedStyle(el).display === 'inline') {
          const line = el.parentElement!;
          if ((line.textContent ?? '').trim() !== (el.textContent ?? '').trim()) continue;
        }
        const target = el.matches('[type="checkbox"], [type="radio"]') ? (el.closest('label') ?? el) : el;
        // Nothing may lie over what an open sheet or dialog offers (the Map pill did).
        if (modal) {
          target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          const c = target.getBoundingClientRect();
          const over = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
          if (over && !target.contains(over) && !over.contains(target))
            found.push(`covered: ${name(el)} by ${name(over)}`);
        }
        const r = target.getBoundingClientRect();
        if (r.width >= TARGET - 0.5 && r.height >= TARGET - 0.5) continue;
        target.scrollIntoView({ block: 'center', inline: 'nearest' });
        const c = target.getBoundingClientRect();
        // The middle of what is seen of it: a long title is cut by its tile, and its uncut middle is elsewhere.
        const seen = { left: c.left, right: c.right, top: c.top, bottom: c.bottom };
        for (let up = target.parentElement; up && up !== document.body; up = up.parentElement) {
          if (getComputedStyle(up).overflowX === 'visible') continue;
          const box = up.getBoundingClientRect();
          seen.left = Math.max(seen.left, box.left);
          seen.right = Math.min(seen.right, box.right);
          seen.top = Math.max(seen.top, box.top);
          seen.bottom = Math.min(seen.bottom, box.bottom);
        }
        const x = (seen.left + seen.right) / 2;
        const y = (seen.top + seen.bottom) / 2;
        // How far a touch still lands on it, up and down, left and right of its middle.
        const reachOf = (dx: number, dy: number) => {
          let far = 0;
          for (; far < TARGET; far++) {
            const at = document.elementFromPoint(x + dx * (far + 1), y + dy * (far + 1));
            if (at === null || !(target.contains(at) || at.closest('label')?.contains(el))) break;
          }
          return far;
        };
        const tall = c.height >= TARGET - 0.5 || reachOf(0, -1) + reachOf(0, 1) + 1 >= TARGET - 1;
        const broad = c.width >= TARGET - 0.5 || reachOf(-1, 0) + reachOf(1, 0) + 1 >= TARGET - 1;
        // Seven days share a phone's width (280px at 320): a day is as tall as any control and as wide as its cell.
        const cell = target.closest('[role="grid"] td');
        const whole = cell !== null && c.width >= cell.getBoundingClientRect().width - 1;
        if (!tall || !(broad || whole))
          found.push(`small target: ${name(el)} ${Math.round(c.width)}×${Math.round(c.height)}`);
      }
      window.scrollTo(0, 0);
      return [...new Set(found)];
    },
    { EDGE, BAND, TARGET, width: page.viewportSize()!.width },
  );
  return [...wide, ...rest];
}
