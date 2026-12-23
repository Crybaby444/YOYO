import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import siteEn from '../messages/site/en.json' with { type: 'json' };
import siteLv from '../messages/site/lv.json' with { type: 'json' };
import siteRu from '../messages/site/ru.json' with { type: 'json' };
import { HOME_ORDER } from '../src/lib/home/order';
import { publishListing, uniqueWord } from './support/catalog';

/**
 * The home below the hero: just listed (real things), recently viewed, what people rent, how it
 * works, the calculator, what the fee pays for, what people say and questions; no closing call. Every way
 * out of these blocks is followed for real.
 */
const LANGUAGES = [
  { locale: 'en', prefix: '', m: en, site: siteEn },
  { locale: 'lv', prefix: '/lv', m: lv, site: siteLv },
  { locale: 'ru', prefix: '/ru', m: ru, site: siteRu },
] as const;

const block = (page: Page, id: string) => page.locator(`[data-home-slide="${id}"]`);

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeAll(async ({ browser }) => {
  // The category shelf and the row need something in the catalog, with a photo.
  await publishListing(browser, { title: `Kayak ${uniqueWord('shelf')}` });
});

for (const { locale, prefix, m, site } of LANGUAGES) {
  test.describe(`the home’s blocks in ${locale}`, () => {
    test('the blocks stand in the agreed order, those with nothing real to show left out', async ({
      page,
    }) => {
      await page.goto(`${prefix}/`);
      const shown = await page
        .locator('[data-home-slide]')
        .evaluateAll((blocks) => blocks.map((b) => b.getAttribute('data-home-slide')));
      expect(shown).toEqual(HOME_ORDER.filter((id) => shown.includes(id)));
      // Always there: everything but the blocks that depend on data (reviews) or on this browser (recent).
      for (const id of HOME_ORDER.filter((id) => !['reviews', 'recent'].includes(id)))
        expect(shown, id).toContain(id);
      // The footer comes after the last block.
      await expect(page.locator('[data-site-footer]')).toBeVisible();
    });

    test('just listed: a plain label, no count, no city pills, the newest thing big and rows, every link opens its page', async ({
      page,
      request,
    }) => {
      const api = (await (await request.get('/api/v1/catalog/listings?country=LV&sort=new')).json()) as {
        total: number;
        items: { id: string; title: string }[];
      };
      await page.goto(`${prefix}/`);
      const near = block(page, 'near');
      // A short plain label: no count, no "nearby" promise (owner, 2026-12-18).
      await expect(near.getByRole('heading', { level: 2 })).toHaveText(m.market.near.title);
      await expect(near).not.toContainText(/nearby|tuvumā|рядом/i);
      // No city pills (and never districts, Q6).
      await expect(near.locator('a[href*="city="], a[href*="district="]')).toHaveCount(0);

      const feature = near.locator('[data-near-feature]');
      const title = (await feature.getByRole('heading', { level: 3 }).textContent())!.trim();
      expect(api.items.map((item) => item.title)).toContain(title);
      await expect(feature).toContainText(/€|EUR/);
      await feature.getByRole('link').click();
      await expect(page).toHaveURL(/\/listings\/[^/]+$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await page.goBack();

      const rows = block(page, 'near').locator('[data-near-row]');
      if ((await rows.count()) > 0) {
        const rowTitle = (await rows.first().getByRole('link').textContent())!.trim();
        await rows.first().getByRole('link').click();
        await expect(page).toHaveURL(/\/listings\/[^/]+$/);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(rowTitle);
        await page.goBack();
      }

      await block(page, 'near').getByRole('link', { name: m.market.near.all }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/search\\?sort=new$`));
    });

    test('recently viewed: there once this browser opened a thing, and Clear takes it away', async ({
      page,
    }) => {
      await page.goto(`${prefix}/`);
      await expect(block(page, 'recent')).toHaveCount(0);
      await block(page, 'near').locator('[data-near-feature]').getByRole('link').click();
      await expect(page).toHaveURL(/\/listings\//);
      await page.goto(`${prefix}/`);
      const recent = block(page, 'recent');
      await expect(recent.getByRole('heading', { level: 2, name: m.catalog.recent.title })).toBeVisible();
      await recent.getByRole('button', { name: m.catalog.recent.clear }).click();
      await expect(block(page, 'recent')).toHaveCount(0);
    });

    test('what the fee pays for: the fee from the settings, four sentences, the way to How it works', async ({
      page,
    }) => {
      await page.goto(`${prefix}/`);
      const fee = block(page, 'fee');
      await expect(fee.getByRole('heading', { level: 2, name: m.market.fee.title })).toBeVisible();
      await expect(fee.locator('[data-fee-figure]')).toHaveText(/\d/);
      await expect(fee.locator('[data-fee-buys]')).toHaveCount(4);
      await expect(fee).toContainText(m.trust.promises.deposit.body);
      await expect(fee).not.toContainText(/refund|no-show/i);
      await fee.getByRole('link', { name: m.market.fee.link }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/how-it-works$`));
    });

    test('how a deal goes: four steps each way, from the same texts as How it works; each column opens its part', async ({
      page,
    }) => {
      await page.goto(`${prefix}/`);
      const how = block(page, 'how');
      await expect(how.getByRole('heading', { level: 2, name: m.market.steps.title })).toBeVisible();
      // Exact: in Latvian "Nomāt" is also a part of "Iznomāt", the other column's name.
      const rentSteps = how
        .getByRole('list', { name: site.howItWorksPage.rent.tab, exact: true })
        .getByRole('listitem');
      await expect(rentSteps).toHaveCount(4);
      await expect(rentSteps.first()).toContainText(m.market.steps.rent.request.title);
      const lendSteps = how.getByRole('list', { name: site.howItWorksPage.lend.tab }).getByRole('listitem');
      await expect(lendSteps).toHaveCount(4);
      await expect(lendSteps.last()).toContainText(m.market.steps.lend.return.title);
      await how.getByRole('link', { name: m.market.steps.rentLink }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/how-it-works#rent$`));
      await expect(page.locator('section#rent h2').first()).toBeInViewport();
      await page.goBack();
      await block(page, 'how').getByRole('link', { name: m.market.lend.how }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/how-it-works#lend$`));
      await expect(page.locator('section#lend h2').first()).toBeInViewport();
    });

    test('what people say: shown only with three real reviews or more, each item link opens its listing', async ({
      page,
    }) => {
      await page.goto(`${prefix}/`);
      const reviews = block(page, 'reviews');
      if ((await reviews.count()) === 0) return; // fewer than three public reviews in this catalog: hidden
      const items = reviews.getByRole('listitem');
      expect(await items.count()).toBeGreaterThanOrEqual(3);
      const link = reviews.locator('[data-review-item]').first();
      const href = (await link.getAttribute('href'))!;
      await link.click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
    });

    test('no closing call: the questions are the last block, then the footer (T-119)', async ({ page }) => {
      await page.goto(`${prefix}/`);
      await expect(block(page, 'closing')).toHaveCount(0);
      await expect(page.locator('main')).not.toContainText(/Need it for a day|Vajag uz dienu|Нужно на день/);
      const last = await page
        .locator('[data-home-slide]')
        .evaluateAll((blocks) => blocks.at(-1)?.getAttribute('data-home-slide'));
      expect(last).toBe('questions');
    });

    test('a category tile opens its category page', async ({ page }) => {
      await page.goto(`${prefix}/`);
      const shelf = block(page, 'categories');
      await expect(shelf.getByRole('heading', { level: 2, name: m.market.categories.title })).toBeVisible();
      const tiles = shelf.getByRole('link');
      expect(await tiles.count()).toBeGreaterThan(0);
      expect(await tiles.count()).toBeLessThanOrEqual(8);
      // Each tile shows a photo or the quiet "No photo" sheet, never both and never nothing.
      for (const tile of await tiles.all())
        expect(await tile.locator('img, [data-no-photo]').count()).toBe(1);
      // The listing published above has a photo, so a tile carries a real cover once the catalog's counts
      // (cached for a minute) have it.
      await expect
        .poll(
          async () => {
            await page.reload();
            return shelf.locator('img').count();
          },
          { timeout: 90_000, intervals: [5_000] },
        )
        .toBeGreaterThan(0);
      const href = (await tiles.first().getAttribute('href'))!;
      expect(href).toMatch(new RegExp(`^${prefix}/c/[^/]+$`));
      await tiles.first().click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });

    test('the calculator: “Free to list.”, “How lending works” lands on the lending part', async ({
      page,
    }) => {
      await page.goto(`${prefix}/`);
      const earn = block(page, 'earn');
      await expect(earn.locator('[data-lend-lead]')).toHaveText(m.market.lend.lead);
      await earn.getByRole('link', { name: m.market.lend.how }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/how-it-works#lend$`));
      await expect(page.locator('section#lend h2').first()).toBeInViewport();
    });

    test('“Lend an item” takes a visitor to sign-in, then to the listing builder', async ({ page }) => {
      await page.goto(`${prefix}/`);
      await block(page, 'earn').getByRole('link', { name: m.market.lend.cta }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/login\\?next=%2Flistings%2Fnew$`));
    });

    test('six questions open in place; “All questions” leads to the FAQ', async ({ page }) => {
      await page.goto(`${prefix}/`);
      const questions = block(page, 'questions');
      await expect(
        questions.getByRole('heading', { level: 2, name: m.market.questions.title }),
      ).toBeVisible();
      await expect(questions.locator('details')).toHaveCount(6);
      await questions.getByText(site.faq.questions.deposit.q).click();
      await expect(questions.getByText(site.faq.questions.deposit.a)).toBeVisible();
      await questions.getByRole('link', { name: m.market.questions.all }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/faq$`));
    });
  });
}

for (const scheme of ['light', 'dark'] as const)
  test(`the home is flat in the ${scheme} theme: no shadows and no gradients from the hero to the footer`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await page.locator('[data-site-footer]').scrollIntoViewIfNeeded();
    const offenders = await page.evaluate(() =>
      [...document.querySelectorAll('main, main *, [data-site-footer], [data-site-footer] *')]
        .map((el) => {
          const style = getComputedStyle(el);
          return {
            what: `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`,
            shadow: style.boxShadow,
            image: style.backgroundImage,
          };
        })
        .filter(({ shadow, image }) => shadow !== 'none' || /gradient/.test(image)),
    );
    expect(offenders).toEqual([]);
  });
