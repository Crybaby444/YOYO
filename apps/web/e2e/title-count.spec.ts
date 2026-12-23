import { expect, test, type Page } from '@playwright/test';
import { asOwnVisitor } from './support/accounts';
import { categoryBySlug, publishListing, uniqueWord } from './support/catalog';

/**
 * The count beside a page's title is exactly as tall as the title's capitals (owner, 2026-12-11): its top on
 * the cap line, its bottom on the baseline, the number in its middle. The capitals are measured from the
 * font the browser really draws, so a change of the display face cannot pass unnoticed.
 */
const WIDTHS = [1440, 768, 390];
const LOCALES = ['', '/lv', '/ru'];

async function measure(page: Page) {
  return page.locator('h1 [data-title-count]').evaluate(async (pill) => {
    const title = pill.closest('h1')?.firstElementChild;
    let number = pill.firstElementChild;
    while (number?.firstElementChild) number = number.firstElementChild;
    if (!title || !number) throw new Error('The title or the number of the pill is missing');

    /** How far a text's ink reaches from the start of its baseline, in CSS px. */
    const ink = async (element: Element, text: string) => {
      const style = getComputedStyle(element);
      // Measured at 1000px: canvas may round the metrics of small text.
      const font = `${style.fontWeight} 1000px ${style.fontFamily}`;
      // Family by family: the stand-in with Arial's shape cannot load where there is no Arial (Linux).
      const loads = await Promise.allSettled(
        style.fontFamily
          .split(',')
          .map((family) => document.fonts.load(`${style.fontWeight} 1000px ${family}`, text)),
      );
      const faces = loads.flatMap((load) => (load.status === 'fulfilled' ? load.value : []));
      if (faces.length === 0) throw new Error(`No web font is loaded for "${text}"`);
      const context = document.createElement('canvas').getContext('2d');
      if (!context) throw new Error('No canvas');
      context.font = font;
      const box = context.measureText(text);
      const scale = parseFloat(style.fontSize) / 1000;
      return {
        up: box.actualBoundingBoxAscent * scale,
        down: box.actualBoundingBoxDescent * scale,
        left: -box.actualBoundingBoxLeft * scale,
        right: box.actualBoundingBoxRight * scale,
      };
    };
    /** Where the baseline of the text before `node` runs: an empty inline block stands on it. */
    const baselineAt = (parent: Element, before: Node | null) => {
      const mark = document.createElement('span');
      mark.style.cssText = 'display:inline-block;width:0;height:0';
      parent.insertBefore(mark, before);
      const y = mark.getBoundingClientRect().bottom;
      mark.remove();
      return y;
    };

    // H in the script of the title: the Cyrillic letters come from another font file.
    const capital = await ink(title, /[А-Я]/i.test(title.textContent ?? '') ? 'Н' : 'H');
    const digits = await ink(number, number.textContent ?? '');

    const baseline = baselineAt(pill.parentElement ?? title, pill);
    const box = pill.getBoundingClientRect();

    // The number in an inline wrapper, so that its own baseline and start can be read.
    const wrapper = document.createElement('span');
    wrapper.append(...number.childNodes);
    number.append(wrapper);
    const digitsLeft = wrapper.getBoundingClientRect().left;
    const digitsBaseline = baselineAt(wrapper, null);
    number.append(...wrapper.childNodes);
    wrapper.remove();

    const digitsTop = digitsBaseline - digits.up;
    const digitsBottom = digitsBaseline + digits.down;
    return {
      top: box.top - (baseline - capital.up),
      bottom: box.bottom - baseline,
      middleY: (digitsTop + digitsBottom) / 2 - (box.top + box.bottom) / 2,
      middleX: digitsLeft + (digits.left + digits.right) / 2 - (box.left + box.right) / 2,
      share: (digitsBottom - digitsTop) / box.height,
    };
  });
}

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

test.beforeAll(async ({ browser, request }) => {
  // A title shows no zero, so on an empty database there must first be a thing to count.
  const tools = await categoryBySlug(request, 'tools');
  const { counts } = (await (await request.get('/api/v1/catalog/category-counts')).json()) as {
    counts: Record<string, number>;
  };
  const counted = [tools, ...tools.children].some((category) => counts[category.id]);
  if (!counted) await publishListing(browser, { title: `Drill ${uniqueWord('count')}` });
});

for (const path of ['/c', '/c/tools']) {
  for (const locale of LOCALES) {
    test(`the count matches the capitals of the title on ${locale}${path}`, async ({ page }) => {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`${locale}${path}`);
        const pill = await measure(page);
        const at = `${width}px: ${JSON.stringify(pill)}`;
        expect(Math.abs(pill.top), `top on the cap line, ${at}`).toBeLessThanOrEqual(1);
        expect(Math.abs(pill.bottom), `bottom on the baseline, ${at}`).toBeLessThanOrEqual(1);
        expect(Math.abs(pill.middleY), `number in the middle, ${at}`).toBeLessThanOrEqual(1);
        expect(Math.abs(pill.middleX), `number in the middle across, ${at}`).toBeLessThanOrEqual(1);
        expect(pill.share, `size of the number, ${at}`).toBeGreaterThanOrEqual(0.44);
        expect(pill.share, `size of the number, ${at}`).toBeLessThanOrEqual(0.51);
      }
    });
  }
}

test('a count that ends in 1 stands in the middle of its pill too', async ({ page, browser }) => {
  const word = uniqueWord('one');
  await publishListing(browser, { title: `Drill ${word}` });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/search?q=${word}`);
    await expect(page.locator('h1 [data-title-count]')).toHaveText('1');
    const pill = await measure(page);
    expect(Math.abs(pill.middleX), `${width}px: ${JSON.stringify(pill)}`).toBeLessThanOrEqual(0.5);
  }
});
