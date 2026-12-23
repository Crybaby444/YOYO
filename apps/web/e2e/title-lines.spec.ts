import { expect, test, type Page } from '@playwright/test';
import { asOwnVisitor } from './support/accounts';
import { person, publishedListing, rigaDay } from './support/deals';

/**
 * Latvian capitals carry a comma below (Ģ Ķ Ļ Ņ) and a bar above (Ā Ē Ī Ū). In a title of two lines the comma of
 * one line must not reach the bar of the next: "UZGAĻU" over "KOFERĪ" read as "KOFERĪ’" (fixed it on
 * phones only). Measured with the title's own font: the lines are at least as far apart as the comma and the bar
 * are tall together. Russian has the same trouble with Д Ц Щ over Й Ё. Every display title of the page counts, on
 * one line or more: what stands on one line today takes two with a longer text.
 */
const MARKS = { lv: { below: 'ĢĶĻŅ', above: 'ĀĒĪŪ' }, ru: { below: 'ДЦЩ', above: 'ЙЁ' } };
const PATHS = ['', '/faq', '/how-it-works', '/terms', '/login', '/c'];

type Font = { weight: string; family: string };
type Marks = { below: string; above: string };
const measured = new Map<string, number>();

/**
 * How tall the marks below one line and above the next are together, in em. They are painted at 1000px and the
 * painted rows are counted: `measureText` answers in coarse steps on Linux, up to 2% more than it paints.
 */
async function marksHeight(page: Page, font: Font, marks: Marks): Promise<number> {
  const key = JSON.stringify([font, marks]);
  const known = measured.get(key);
  if (known !== undefined) return known;
  const height = await page.evaluate(
    async ({ font, marks }) => {
      const SIZE = 1000;
      const all = marks.below + marks.above;
      // Family by family: the stand-in with Arial's shape cannot load where there is no Arial (Linux).
      const loads = await Promise.allSettled(
        font.family
          .split(',')
          .map((family) => document.fonts.load(`${font.weight} ${SIZE}px ${family}`, all)),
      );
      if (!loads.some((load) => load.status === 'fulfilled' && load.value.length > 0))
        throw new Error(`No web font is loaded for "${all}"`);
      const canvas = document.createElement('canvas');
      canvas.width = 4 * SIZE;
      canvas.height = 2 * SIZE;
      const pen = canvas.getContext('2d', { willReadFrequently: true })!;
      const baseline = 1.4 * SIZE;
      /** The first and the last painted row of a text. */
      const rows = (text: string) => {
        pen.clearRect(0, 0, canvas.width, canvas.height);
        pen.font = `${font.weight} ${SIZE}px ${font.family}`;
        pen.fillText(text, 0.2 * SIZE, baseline);
        const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
        const painted: number[] = [];
        for (let y = 0; y < canvas.height; y++)
          for (let x = 0; x < canvas.width; x++)
            if (data[(y * canvas.width + x) * 4 + 3]! > 127) {
              painted.push(y);
              break;
            }
        if (painted.length === 0) throw new Error(`Nothing is painted for "${text}"`);
        return { top: painted[0]!, bottom: painted.at(-1)! + 1 };
      };
      return (rows(marks.below).bottom - baseline + (baseline - rows(marks.above).top)) / SIZE;
    },
    { font, marks },
  );
  measured.set(key, height);
  return height;
}

for (const [lang, marks] of Object.entries(MARKS))
  for (const path of PATHS.map((rest) => `/${lang}${rest}`))
    for (const width of [390, 1024, 1440])
      test(`the marks of two title lines never touch: ${path} at ${width}`, async ({ page, context }) => {
        await asOwnVisitor(context);
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        const titles = await page.evaluate(
          (lang) =>
            [
              ...document.querySelectorAll<HTMLElement>(
                '.type-title, .type-section, .type-block, h1.font-display, h2.font-display, h3.font-display',
              ),
            ]
              .filter(
                (title) =>
                  title.matches(`:lang(${lang})`) && title.checkVisibility() && title.innerText.trim() !== '',
              )
              .map((title) => {
                const { fontWeight, fontFamily, fontSize, lineHeight } = getComputedStyle(title);
                return {
                  text: title.innerText,
                  font: { weight: fontWeight, family: fontFamily },
                  size: parseFloat(fontSize),
                  has: parseFloat(lineHeight),
                };
              }),
          lang,
        );
        const touching: string[] = [];
        for (const { text, font, size, has } of titles) {
          const needs = (await marksHeight(page, font, marks)) * size;
          if (has < needs)
            touching.push(`"${text}": lines ${has.toFixed(1)}px apart, marks need ${needs.toFixed(1)}px`);
        }
        expect(titles.length).toBeGreaterThan(0);
        expect(touching).toEqual([]);
      });

for (const path of ['/ru/privacy', '/ru/terms', '/lv/privacy', '/lv/terms', '/lv/cookies', '/ru/faq'])
  test(`no word of the title is cut in two: ${path}`, async ({ page, context }) => {
    await asOwnVisitor(context);
    await page.goto(path);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      const words = page.locator('h1 [data-rise-word]');
      const cut = await words.evaluateAll((all) =>
        all
          .filter((word) => {
            const letters = [...word.children].map((letter) => letter.getBoundingClientRect());
            return (
              letters.some((box) => Math.abs(box.top - letters[0]!.top) > 2) ||
              letters.some((box) => box.right > innerWidth)
            );
          })
          .map((word) => word.textContent),
      );
      expect(await words.count()).toBeGreaterThan(0);
      expect(cut, `${width}px`).toEqual([]);
    }
  });

/** People name their items in their own language: the marks need their room on a page of any other language too. */
for (const [title, marks] of [
  ['Koferis ar uzgaļu komplektu, putekļu nosūcēju, ķīļiem un šķēlēm', MARKS.lv],
  ['Электрический культиватор для дачи с вёдрами, ещё йогурт и щётки', MARKS.ru],
] as const)
  test(`the title of a deal keeps its marks apart on an English page: ${title.split(' ')[0]}`, async ({
    browser,
    baseURL,
  }) => {
    const owner = await person(browser, baseURL, 'Andris');
    const { page } = await person(browser, baseURL, 'Anna');
    const listingId = await publishedListing(owner.page, owner.page.request, title);
    const asked = await page.request.post('/api/v1/bookings', {
      data: { listingId, start: rigaDay(3), end: rigaDay(5) },
    });
    expect(asked.status(), await asked.text()).toBe(201);
    const { booking } = (await asked.json()) as { booking: { id: string } };

    for (const path of [`/bookings/${booking.id}`, '/bookings'])
      for (const width of [390, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const heading = page.getByRole('heading', { name: title });
        await expect(heading).toBeVisible();
        const { font, size, has } = await heading.evaluate((el) => {
          // The lines are as far apart as the innermost block that holds the words says.
          const style = getComputedStyle(el.querySelector('.text-display-fit') ?? el);
          return {
            font: { weight: style.fontWeight, family: style.fontFamily },
            size: parseFloat(style.fontSize),
            has: parseFloat(style.lineHeight),
          };
        });
        const needs = (await marksHeight(page, font, marks)) * size;
        expect.soft(has, `${path} at ${width}px`).toBeGreaterThanOrEqual(needs - 0.05);
      }
    await owner.page.context().close();
    await page.context().close();
  });
