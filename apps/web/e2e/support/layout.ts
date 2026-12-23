import type { Page } from '@playwright/test';

type Overflow = { what: string; scrollWidth: number; clientWidth: number };

/**
 * Waits for the web fonts, so text is measured at its final width. Returns a plain value (WebKit never
 * settled an evaluate that handed back the FontFaceSet itself) and gives up after a few seconds.
 */
export async function fontsReady(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.race([
      document.fonts.ready.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000)),
    ]),
  );
}

/** Every horizontal overflow on the page: the page itself, any h1, any display-face text. */
export async function overflows(page: Page): Promise<Overflow[]> {
  await fontsReady(page);
  // The screen's own width: a phone zooms out over a page that is too wide, and `innerWidth` grows with it.
  const screen = page.viewportSize()!.width;
  return page.evaluate((screen) => {
    const found: { what: string; scrollWidth: number; clientWidth: number }[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > screen) {
      // Name the innermost elements that stick out past the right edge, so a failure says what to fix.
      const clipped = (el: HTMLElement) => {
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
          if (getComputedStyle(up).overflowX !== 'visible') return true;
        }
        return false;
      };
      const out = [...document.body.querySelectorAll<HTMLElement>('*')].filter(
        (el) => el.getBoundingClientRect().right > screen + 0.5 && !clipped(el),
      );
      const culprits = out
        .filter((el) => !out.some((other) => other !== el && el.contains(other)))
        .slice(0, 3)
        .map(
          (el) =>
            `<${el.tagName.toLowerCase()}> "${el.textContent?.replace(/\s+/g, ' ').trim().slice(0, 40)}"`,
        );
      found.push({
        what: `page (sticking out: ${culprits.join(', ')})`,
        scrollWidth: root.scrollWidth,
        clientWidth: screen,
      });
    }
    // Text kept for screen readers only (a 1px clipped box, `sr-only`) cannot stick out of anything.
    const visuallyHidden = (el: HTMLElement) => {
      for (let e: HTMLElement | null = el; e && e !== document.body; e = e.parentElement) {
        const style = getComputedStyle(e);
        if (e.getBoundingClientRect().width <= 1 && style.overflow === 'hidden') return true;
      }
      return false;
    };
    // Display text: the face itself, or one of the heading roles of DESIGN.md "Type" that set it.
    for (const el of document.querySelectorAll<HTMLElement>(
      'h1, .font-display, .type-hero, .type-title, .type-section, .type-block',
    )) {
      if (visuallyHidden(el)) continue;
      // A running row (What is Yoyo's night: two identical halves sliding sideways, hidden from readers) runs
      // past both edges by design and is cut by its section; the page check above still catches it leaking.
      if (el.getAttribute('aria-hidden') === 'true' && el.querySelector(':scope > [data-track]')) continue;
      // Inline display text (the wordmark inside the hero h1) is measured through its block.
      if (getComputedStyle(el).display === 'inline') continue;
      if (el.scrollWidth > el.clientWidth) {
        const what = `<${el.tagName.toLowerCase()}> "${el.innerText.replace(/\s+/g, ' ').trim()}"`;
        found.push({ what, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
      }
    }
    return found;
  }, screen);
}

/**
 * Waits until nothing with an end is moving: pages fade in and grow a little as they open, so a measurement
 * taken on the way is not the page's own (axe read text at 2.8:1 to 4.3:1, an edge stood 1 px off, run to run).
 * Endless animations (a loading pulse) do not count, nor do those tied to the scroll position (`.reveal`): they
 * stand still, still "running", until the person scrolls.
 */
export async function animationsDone(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== 'running' ||
          a.timeline !== document.timeline ||
          a.effect?.getComputedTiming().endTime === Infinity,
      ),
  );
}
