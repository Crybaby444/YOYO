import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '../messages/site/en.json' with { type: 'json' };
import main from '../messages/en.json' with { type: 'json' };
import lv from '../messages/site/lv.json' with { type: 'json' };
import ru from '../messages/site/ru.json' with { type: 'json' };
import mainLv from '../messages/lv.json' with { type: 'json' };
import mainRu from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { HOME_ORDER } from '../src/lib/home/order';
import { animationsDone, fontsReady } from './support/layout';
import { publishListing, uniqueWord, type Published } from './support/catalog';
import { PHONE } from './support/phone';

const LANGUAGES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;

// What is Yoyo is merged into the home (owner, 2026-12-18): its address leads home for good.
for (const { locale, prefix } of LANGUAGES) {
  test(`What is Yoyo in ${locale} moves to the home (308), where real things to rent come first`, async ({
    page,
    request,
  }) => {
    const answer = await request.get(`${prefix}/what-is-yoyo`, { maxRedirects: 0 });
    expect(answer.status()).toBe(308);
    expect(new URL(answer.headers()['location']!, 'http://localhost').pathname).toBe(prefix || '/');
    await page.goto(`${prefix}/what-is-yoyo`);
    await expect(page).toHaveURL(new RegExp(`${prefix}/?$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // The slogan blocks are gone; right under the first screen stand real listings.
    await expect(page.locator('[data-home-slide="near"] [data-near-feature]')).toBeAttached();
    // Nothing of the old stage: no canvas, no loader, no script scene.
    await expect(page.locator('canvas, [data-home-loader], [data-home]')).toHaveCount(0);
  });
}

test('the home: the wordmark and the two ways in; on a computer the header holds the one search field, here too', async ({
  page,
}) => {
  await page.goto('/');
  const header = page.getByRole('banner');
  const field = header.getByRole('combobox', { name: main.nav.search, includeHidden: true });
  await expect(page.getByRole('heading', { level: 1, name: main.market.hero.title })).toBeVisible();
  // The home has no search box of its own any more (owner): the header's field is there from the start.
  await expect(page.getByRole('main').getByRole('search')).toHaveCount(0);
  await expect(field).toBeVisible();
  await expect(header.getByRole('navigation', { name: main.nav.main })).toBeVisible();
  await expect(page.locator('a[href$="/what-is-yoyo"]')).toHaveCount(0);
  await field.fill('drill');
  await field.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=drill$/);
  // The results page has no box of its own: the header's field holds the words that were searched.
  await expect(page.getByRole('main').getByRole('search')).toHaveCount(0);
  await expect(field).toHaveValue('drill');
  // The slash key brings the focus to it, the words selected, so typing replaces them.
  await page.getByRole('heading', { level: 1 }).click();
  await page.keyboard.press('/');
  await expect(field).toBeFocused();
  await page.keyboard.type('tent');
  await expect(field).toHaveValue('tent');
});

test.describe('the home’s frame (owner, 2026-12-11: no stack of equal screens)', () => {
  // The row needs something in the catalog, with a photo.
  let item: Published;
  /**
   * Opens the item's page and waits until the page has written it into this browser's recently viewed list
   * (`RememberViewed`, after hydration), so the home's row is there when we go back.
   */
  const openItem = async (page: Page) => {
    await page.goto(`/listings/${item.id}-${item.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: item.title })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('yoyo-recent') ?? ''))
      .toContain(item.id);
  };
  test.beforeAll(async ({ browser }) => {
    item = await publishListing(browser, { title: `Tent ${uniqueWord('home')}` });
  });

  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 640],
  ] as const) {
    test(`at ${width}px only the first block fills the screen, the others are as high as what they hold`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      const blocks = page.locator('[data-home-slide]');
      await expect(page.locator('[data-home-slide="near"]')).toBeVisible();
      const all = await blocks.evaluateAll((sections) =>
        sections.map((section) => {
          const inner = getComputedStyle(section.firstElementChild!);
          return {
            id: section.getAttribute('data-home-slide'),
            height: section.getBoundingClientRect().height,
            minHeight: getComputedStyle(section).minHeight,
            padding: [inner.paddingTop, inner.paddingBottom],
          };
        }),
      );
      // The agreed order; blocks with nothing real to show are left out,
      // never moved. No districts block (owner, Q6).
      const ids = all.map((block) => block.id!);
      expect(ids).toEqual(HOME_ORDER.filter((id) => ids.includes(id)));
      await expect(
        page.getByRole('main').getByRole('heading', { name: /district|rajon|район/i }),
      ).toHaveCount(0);
      // No closing call: the questions are the last chapter, and the footer comes after them.
      await expect(page.locator('[data-home-slide="closing"]')).toHaveCount(0);
      expect(
        await page.locator('[data-home-slide="questions"]').evaluate((last) => {
          const footer = document.querySelector('[data-site-footer]');
          return (
            last.nextElementSibling === null &&
            footer !== null &&
            Boolean(last.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING)
          );
        }),
      ).toBe(true);
      expect(all[0]!.height).toBeGreaterThanOrEqual(height - 84);
      // The chapter interval, tight (no empty bands): 32px on a phone, 56px from 640px, 72px from lg.
      const chapter = width < 640 ? '32px' : width < 1024 ? '56px' : '72px';
      for (const block of all.slice(1)) {
        expect(['auto', '0px'], block.id!).toContain(block.minHeight);
        expect(block.padding, block.id!).toEqual([chapter, chapter]);
      }
      // Near you fits a laptop's screen: the big thing and its rows side by side, not a tower.
      if (width === 1440) expect(all.find((block) => block.id === 'near')!.height).toBeLessThan(1000);

      // A section heading, a step under the calculator's.
      const size = (id: string) =>
        page.locator(`#${id}`).evaluate((heading) => parseFloat(getComputedStyle(heading).fontSize));
      expect(await size('home-near')).toBeLessThan(await size('home-lend'));

      // Category links: no "Popular now" under the search (owner), the eight tiles of What people rent.
      await expect(page.locator('[data-popular-now]')).toHaveCount(0);
      const tiles = page.locator('[data-home-slide="categories"] a');
      expect(await tiles.count()).toBeGreaterThan(0);
      expect(await tiles.count()).toBeLessThanOrEqual(8);
      for (const href of await tiles.evaluateAll((links) => links.map((a) => a.getAttribute('href'))))
        expect(href).toMatch(/^\/c\/[^/]+$/);
      // Six of the FAQ's questions, and the way to all of them.
      await expect(page.locator('[data-home-slide="questions"] details')).toHaveCount(6);
      await expect(
        page.locator('[data-home-slide="earn"]').getByRole('link', { name: main.market.lend.cta }),
      ).toHaveAttribute('href', '/listings/new');
      // Two ways to lend: the hero's and the calculator's (the closing call is cut).
      await expect(page.getByRole('main').locator('a[href="/listings/new"]')).toHaveCount(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }

  test('the row of what this browser opened comes after a visit, and Clear takes it away', async ({
    page,
  }) => {
    await page.goto('/');
    const row = page.locator('[data-home-slide="recent"]');
    await expect(page.locator('[data-home-slide="near"]')).toBeVisible();
    await expect(row).toHaveCount(0);
    await openItem(page);
    await page.goto('/');
    await expect(row.getByRole('heading', { level: 2, name: main.catalog.recent.title })).toBeVisible();
    await expect(row.getByRole('listitem')).toHaveCount(1);
    await expect(row.getByRole('link', { name: item.title })).toBeVisible();
    await row.getByRole('button', { name: main.catalog.recent.clear }).click();
    await expect(row).toHaveCount(0);
  });

  test('a cover that fails before the page’s code runs shows “No photo”, not a broken image', async ({
    page,
  }) => {
    // The scripts wait until the photos have failed, so no error event ever reaches React.
    let release = () => {};
    const photosFailed = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/v1/media/**', (route) => route.abort());
    await page.route('**/_next/static/**/*.js*', async (route) => {
      await photosFailed;
      await route.continue();
    });
    await page.goto('/', { waitUntil: 'commit' });
    const row = page.locator('[data-home-slide="near"]');
    await row.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        row
          .locator('img')
          .evaluateAll(
            (all) =>
              all.length > 0 &&
              all.every(
                (img) => (img as HTMLImageElement).complete && !(img as HTMLImageElement).naturalWidth,
              ),
          ),
      )
      .toBe(true);
    release();
    await expect(row.locator('img')).toHaveCount(0);
    await expect(row.getByText(main.catalog.card.noPhoto).first()).toBeVisible();
    // The big one and every row: the quiet sheet, never a broken picture.
    expect(await row.locator('[data-no-photo]').count()).toBe(
      1 + (await row.locator('[data-near-row]').count()),
    );
  });

  for (const width of [320, 375, 1440])
    test.describe(`${width}px`, () => {
      if (width < 640) test.use(PHONE);
      test(`at ${width}px “No photo” keeps clear of the heart and the discount badge`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.route('**/api/v1/media/**', (route) => route.abort());
        // The catalog's cards on the home are the row of what this browser opened.
        await openItem(page);
        await page.goto('/');
        const row = page.locator('[data-home-slide="recent"]');
        await row.scrollIntoViewIfNeeded();
        await expect(row.getByRole('listitem').first()).toBeVisible();
        await expect(row.locator('article img')).toHaveCount(0);
        // Every drawn piece of the placeholder (its words, or the mark a narrow card shows instead) against the
        // heart and the discount badge.
        const hits = await row.locator('li').evaluateAll(
          (cards, words) =>
            cards.flatMap((card) => {
              const cover = card.querySelector('article > div')!;
              const shown: DOMRect[] = [...cover.querySelectorAll('svg')].map((svg) =>
                svg.getBoundingClientRect(),
              );
              const walk = document.createTreeWalker(cover, NodeFilter.SHOW_TEXT);
              for (let node = walk.nextNode(); node; node = walk.nextNode()) {
                // Words kept for screen readers only (a 1px box) are not drawn.
                const box = node.parentElement!.getBoundingClientRect();
                if (node.textContent?.trim() !== words || box.width <= 1 || box.height <= 1) continue;
                const range = document.createRange();
                range.selectNodeContents(node);
                shown.push(...range.getClientRects());
              }
              const drawn = shown.filter((r) => r.width > 1 && r.height > 1);
              const corners = [...card.querySelectorAll('button, article > div > span.rounded-pill')].map(
                (el) => el.getBoundingClientRect(),
              );
              const meet = (a: DOMRect, b: DOMRect) =>
                a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
              return [
                drawn.length === 0 ? 'nothing shown' : '',
                ...drawn.flatMap((a) =>
                  corners
                    .filter((b) => meet(a, b))
                    .map(() => `overlap at ${Math.round(a.left)},${Math.round(a.top)}`),
                ),
              ].filter(Boolean);
            }),
          main.catalog.card.noPhoto,
        );
        expect(hits).toEqual([]);
      });
    });

  test('covers that load stay: the big one, the rows and the cards of what this browser opened', async ({
    page,
  }) => {
    await openItem(page);
    await page.goto('/');
    const near = page.locator('[data-home-slide="near"]');
    // The covers load lazily: bring each into view.
    for (const img of await near.locator('img').all()) await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        near
          .locator('img')
          .evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0)),
      )
      .toBe(true);
    await expect(near.locator('[data-no-photo]')).toHaveCount(0);
    const row = page.locator('[data-home-slide="recent"]');
    await row.scrollIntoViewIfNeeded();
    const covers = row.locator('article img');
    await expect
      .poll(() => covers.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0)))
      .toBe(true);
    await expect(covers).toHaveCount(await row.getByRole('listitem').count());
    await expect(row.getByText(main.catalog.card.noPhoto)).toHaveCount(0);
  });
});

test('on a phone the header’s magnifier stretches out into the field inside the bar, the home too', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: main.nav.search }).click();
  const search = page.getByRole('banner').getByRole('combobox', { name: main.nav.search });
  await expect(search).toBeFocused();
  // The field takes the bar once it has stretched out: most of the capsule's width, nothing off the screen.
  const capsule = (await page.locator('[data-header-capsule]').boundingBox())!;
  await expect
    .poll(async () => (await search.locator('xpath=ancestor::form').boundingBox())!.width)
    .toBeGreaterThan(capsule.width * 0.6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await search.fill('tent');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=tent$/);
});

test('a signed-in person who opens the old What is Yoyo address lands on the home, header and all', async ({
  page,
  context,
}) => {
  await asOwnVisitor(context);
  await registerByApi(page.request);
  await page.goto('/what-is-yoyo');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: main.market.hero.title })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Account menu/ })).toBeVisible();
});

test.describe('the hero (A-T-063 §5.2)', () => {
  const HOMES = [
    { locale: 'en', prefix: '', m: main },
    { locale: 'lv', prefix: '/lv', m: mainLv },
    { locale: 'ru', prefix: '/ru', m: mainRu },
  ] as const;
  const SIZES = [
    [320, 640],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ] as const;

  // Still letters, so the lines are measured where they end up.
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const { locale, prefix, m } of HOMES) {
    for (const [width, height] of SIZES) {
      test(`${locale} at ${width}×${height}: the YOYO wordmark fills the width ${width < 640 ? 'in two lines, YO over YO' : 'on one line'}, centred in the room, the two ways in at the bottom right, all on the first screen`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height });
        await page.goto(`${prefix}/`);
        await expect(page.getByRole('heading', { level: 1, name: m.market.hero.title })).toBeVisible();
        await fontsReady(page);
        const box = await page.evaluate(() => {
          const mark = document.querySelector('[data-hero-wordmark]')!;
          const range = document.createRange();
          range.selectNodeContents(mark);
          const room = mark.closest('.hero-room')!;
          const pad = getComputedStyle(room);
          const roomRect = room.getBoundingClientRect();
          const rect = (el: Element) => {
            const r = el.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
          };
          const text = range.getBoundingClientRect();
          return {
            lines: range.getClientRects().length,
            text: { left: text.left, width: text.width },
            mark: rect(mark),
            inner: {
              left: roomRect.left + parseFloat(pad.paddingLeft),
              width: roomRect.width - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight),
            },
            room: { top: roomRect.top + parseFloat(pad.paddingTop), gap: parseFloat(pad.rowGap) },
            promise: document.querySelector('[data-hero-promise]') !== null,
            description: rect(document.querySelector('[data-hero-description]')!),
            buttons: [...document.querySelectorAll('[data-hero-actions] a')].map(rect),
            scroll: document.documentElement.scrollWidth,
          };
        });
        const what = JSON.stringify(box);
        // One line (two on a phone: YO over YO, so the tall first screen is filled), as wide as the page's content (the word's own side bearings aside), never wider.
        expect(box.lines, what).toBe(width < 640 ? 2 : 1);
        expect(box.text.width, what).toBeGreaterThan(box.inner.width * 0.95);
        expect(box.text.width, what).toBeLessThanOrEqual(box.inner.width + 1);
        // Centred: as far from the left edge of the content as from its right.
        const right = box.inner.left + box.inner.width;
        expect(
          Math.abs(box.text.left - box.inner.left - (right - box.text.left - box.text.width)),
          what,
        ).toBeLessThanOrEqual(8);
        // No promise any more; the H1's one line of description is for screen readers only.
        expect(box.promise, what).toBe(false);
        expect(box.description.right - box.description.left, what).toBeLessThanOrEqual(1);
        // The two ways in under the word, on the first screen, the last one on the content's right edge.
        expect(box.buttons, what).toHaveLength(2);
        for (const b of box.buttons) {
          expect(b.top, what).toBeGreaterThanOrEqual(box.mark.bottom - 1);
          expect(b.bottom, what).toBeLessThanOrEqual(height);
          expect(b.left, what).toBeGreaterThanOrEqual(0);
          expect(b.right, what).toBeLessThanOrEqual(width);
        }
        expect(Math.abs(Math.max(...box.buttons.map((b) => b.right)) - right), what).toBeLessThanOrEqual(2);
        // The word stands in the middle of the room above the buttons (so a little above the screen's middle).
        const above = Math.min(...box.buttons.map((b) => b.top)) - box.room.gap;
        const middle = (box.room.top + above) / 2;
        expect(Math.abs((box.mark.top + box.mark.bottom) / 2 - middle), what).toBeLessThanOrEqual(2);
        expect(box.scroll).toBeLessThanOrEqual(width);
      });
    }

    // The guarantees' line left the home (owner, 2026-12-17), "Popular now" and the search box left it too
    // (owner, 2026-12-18); the hanging yo-yo left it too, and the promise: the first block is
    // the YOYO wordmark and the two ways in.
    test(`${locale}: the first block is the YOYO wordmark, "Find a thing" and "Lend an item", nothing else`, async ({
      page,
    }) => {
      await page.goto(`${prefix}/`);
      await expect(page.getByRole('heading', { level: 1, name: m.market.hero.title })).toBeVisible();
      const first = page.locator('[data-home-slide="hero"]');
      await expect(first.locator('[data-trust-row], [data-trust-item], [data-popular-now]')).toHaveCount(0);
      await expect(first.getByRole('search')).toHaveCount(0);
      await expect(first.locator('input, ul, canvas, [data-about-tab]')).toHaveCount(0);
      // The wordmark is text named "Yoyo" in the H1: no yo-yo, no string, no picture to fetch, no script scene.
      await expect(first.getByRole('img', { name: 'Yoyo' })).toHaveText('YOYO');
      await expect(first.locator('[data-hero-yoyo], svg, img, canvas')).toHaveCount(0);
      const links = first.getByRole('link');
      await expect(links).toHaveCount(2);
      await expect(links.nth(0)).toHaveText(m.market.hero.find);
      // No visible promise: what the first screen shows is the word and the two buttons.
      await expect(first.locator('[data-hero-promise]')).toHaveCount(0);
      await expect(first).not.toContainText(/nearby|tuvumā|tepat|рядом/i);
      await expect(links.nth(1)).toHaveText(m.market.lend.cta);
      await links.nth(0).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/search$`));
      await page.goBack();
      await first.getByRole('link', { name: m.market.lend.cta }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/login\\?next=%2Flistings%2Fnew`));
      const gone = { en: 'Contract first', lv: 'Vispirms līgums', ru: 'Сначала договор' }[locale];
      await expect(page.getByText(gone)).toHaveCount(0);
    });

    // Both themes (owner, 2026-12-14): the home has no WCAG A / AA issue, contrast too.
    for (const theme of ['light', 'dark'] as const) {
      test(`${locale}: the home passes axe (WCAG A/AA) in the ${theme} theme at 390 and 1440`, async ({
        page,
        baseURL,
      }) => {
        await page.context().addCookies([{ name: 'yoyo-theme', value: theme, url: baseURL! }]);
        for (const [width, height] of [
          [390, 844],
          [1440, 900],
        ] as const) {
          await page.setViewportSize({ width, height });
          await page.goto(`${prefix}/`);
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await expect(page.locator('[data-hero-actions]')).toBeVisible();
          await page.waitForLoadState('networkidle');
          await animationsDone(page);
          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();
          const found = violations.flatMap((v) =>
            v.nodes.map(
              (n) => `${theme} ${width}px: ${v.id} ${n.target.join(' ')} — ${n.any[0]?.message ?? v.help}`,
            ),
          );
          expect.soft(found).toEqual([]);
        }
      });
    }
  }

  // The wordmark is the same word in every language: one size and one place in EN, LV and RU.
  for (const [width, height] of SIZES) {
    test(`at ${width}×${height} the wordmark stands the same in EN, LV and RU`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const marks: { font: number; top: number; left: number; width: number }[] = [];
      for (const { prefix, m } of HOMES) {
        await page.goto(`${prefix}/`);
        await expect(page.getByRole('heading', { level: 1, name: m.market.hero.title })).toBeVisible();
        await fontsReady(page);
        marks.push(
          await page.evaluate(() => {
            const el = document.querySelector('[data-hero-wordmark]')!;
            const r = el.getBoundingClientRect();
            return {
              font: parseFloat(getComputedStyle(el).fontSize),
              top: r.top,
              left: r.left,
              width: r.width,
            };
          }),
        );
      }
      const [first, ...rest] = marks;
      for (const other of rest)
        for (const key of ['font', 'top', 'left', 'width'] as const)
          expect(Math.abs(other[key] - first![key]), `${key}: ${JSON.stringify(marks)}`).toBeLessThanOrEqual(
            1,
          );
    });
  }

  test('at 1440 the header’s field is on the home from the first paint, the keys reach it, and the bar holds still', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const header = page.getByRole('banner');
    const field = header.getByRole('combobox', { name: main.nav.search });
    await expect(field).toBeVisible();
    await expect(page.locator('[data-header-search]')).not.toHaveAttribute('inert', '');
    const layout = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-header-capsule] > *')].map((el) => {
          const r = el.getBoundingClientRect();
          return [Math.round(r.left), Math.round(r.width)];
        }),
      );
    // The bar settles once the session is known: a visitor's one Sign in arrives after the first paint and
    // the field gives them room (an old header behaviour, the same on /c). Measure
    // "holds still" from there on.
    await expect(header.getByRole('link', { name: main.header.signIn, exact: true })).toBeVisible();
    await page.waitForLoadState('networkidle');
    let before = await layout();
    await expect
      .poll(async () => {
        const now = await layout();
        const same = JSON.stringify(now) === JSON.stringify(before);
        before = now;
        return same;
      })
      .toBe(true);
    await page.locator('h1').click();
    await page.keyboard.press('/');
    await expect(field).toBeFocused();
    await page.locator('h1').click();
    await page.keyboard.press('ControlOrMeta+k');
    await expect(field).toBeFocused();
    await field.blur();
    // Scrolled away and back: the header comes back with its field, nothing in the bar moved.
    await page.mouse.wheel(0, 1400);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
    await page.mouse.wheel(0, -200);
    await expect(field).toBeVisible();
    expect(await layout()).toEqual(before);
  });

  test('other pages keep the header’s field from the start', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ['/', '/c', '/search', '/lv/c']) {
      await page.goto(path);
      await expect(page.getByRole('banner').getByRole('combobox')).toBeVisible();
      await expect(page.locator('[data-header-search]')).not.toHaveAttribute('inert', '');
    }
  });
});
