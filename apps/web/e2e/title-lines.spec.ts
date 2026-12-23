import { expect, test } from '@playwright/test';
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

for (const [lang, marks] of Object.entries(MARKS))
  for (const path of PATHS.map((rest) => `/${lang}${rest}`))
    for (const width of [390, 1024, 1440])
      test(`the marks of two title lines never touch: ${path} at ${width}`, async ({ page, context }) => {
        await asOwnVisitor(context);
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        const { seen, touching } = await page.evaluate(
          ({ lang, marks }) => {
            const pen = document.createElement('canvas').getContext('2d')!;
            const titles = [
              ...document.querySelectorAll<HTMLElement>(
                '.type-title, .type-section, .type-block, h1.font-display, h2.font-display, h3.font-display',
              ),
            ].filter(
              (title) =>
                title.matches(`:lang(${lang})`) && title.checkVisibility() && title.innerText.trim() !== '',
            );
            const touching: string[] = [];
            for (const title of titles) {
              const style = getComputedStyle(title);
              pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
              const needs =
                pen.measureText(marks.below).actualBoundingBoxDescent +
                pen.measureText(marks.above).actualBoundingBoxAscent;
              const has = parseFloat(style.lineHeight);
              if (has < needs)
                touching.push(
                  `"${title.innerText}": lines ${has.toFixed(1)}px apart, marks need ${needs.toFixed(1)}px`,
                );
            }
            return { seen: titles.length, touching };
          },
          { lang, marks },
        );
        expect(seen).toBeGreaterThan(0);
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
        const [has, needs] = await heading.evaluate((el, marks) => {
          // The lines are as far apart as the innermost block that holds the words says.
          const block = el.querySelector('.text-display-fit') ?? el;
          const style = getComputedStyle(block);
          const pen = document.createElement('canvas').getContext('2d')!;
          pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          return [
            parseFloat(style.lineHeight),
            pen.measureText(marks.below).actualBoundingBoxDescent +
              pen.measureText(marks.above).actualBoundingBoxAscent,
          ] as const;
        }, marks);
        expect.soft(has, `${path} at ${width}px`).toBeGreaterThanOrEqual(needs - 0.05);
      }
    await owner.page.context().close();
    await page.context().close();
  });
