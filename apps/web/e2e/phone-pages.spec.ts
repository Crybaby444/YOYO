import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import dealsEn from '../messages/deals/en.json' with { type: 'json' };
import { asOwnVisitor } from './support/accounts';
import { publishListing, uniqueWord } from './support/catalog';
import { rigaDay } from './support/deals';
import { serveBlankMapTiles } from './support/listings';
import { LANGUAGES, PHONE, PHONES, problems } from './support/phone';
import {
  contentShown,
  LAYER,
  longConversation,
  phoneLayers,
  phonePages,
  phoneWorld,
  signInAs,
  type PhoneWorld,
} from './support/phone-world';

/**
 * The phone version of the working pages: the catalog, a listing, messages, notifications, deals, the
 * wallet, saved, settings, the builder and the identity check, with REAL content on them (a deal in every state,
 * long Latvian and Russian names, a conversation, a wallet's history), follow the rules of the home and the
 * profile (phone-layout.spec.ts): one left edge, 44px targets, no empty band, nothing cut, broken or overlapping.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' }, ...PHONE, actionTimeout: 20_000 });
// 23 screens at five widths, each with axe: under a minute alone, several on a busy machine.
test.setTimeout(900_000);

let world: PhoneWorld;
test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  world = await phoneWorld(browser, baseURL);
});

for (const scheme of ['light', 'dark'] as const)
  for (const { locale, prefix } of LANGUAGES)
    for (const who of ['visitor', 'renter', 'owner'] as const)
      test.describe(`${locale} ${scheme}, ${who}`, () => {
        test.use({ colorScheme: scheme });

        test('every page holds the phone rules at every width', async ({ page, context }) => {
          await asOwnVisitor(context);
          await serveBlankMapTiles(page);
          if (who !== 'visitor') await signInAs(page, world[who].email);
          // The geometry does not depend on the theme: in the dark the narrowest and the usual phone are enough.
          const widths = PHONES.filter(([w]) => scheme === 'light' || w === 320 || w === 390);
          for (const [screen, path, ready] of phonePages(world)[who])
            await test.step(screen, async () => {
              await page.setViewportSize({ width: widths[0]![0], height: widths[0]![1] });
              await page.goto(`${prefix}${path}`);
              await expect(page.locator(ready).first()).toBeVisible({ timeout: 20_000 });
              await contentShown(page);
              for (const [width, height] of widths) {
                await page.setViewportSize({ width, height });
                expect.soft(await problems(page), `${screen}, ${locale} ${scheme} ${width}px`).toEqual([]);
              }
              // The map's own markup is a library's; the rest of the page has no violation at 390px.
              await page.setViewportSize({ width: 390, height: 844 });
              const { violations } = await new AxeBuilder({ page }).exclude('.leaflet-container').analyze();
              expect
                .soft(
                  violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
                  `axe: ${screen}, ${locale} ${scheme}`,
                )
                .toEqual([]);
            });
        });
      });

for (const language of LANGUAGES)
  for (const who of ['visitor', 'renter', 'owner'] as const)
    test(`what opens over a page holds the phone rules: ${language.locale}, ${who}`, async ({
      page,
      context,
    }) => {
      await asOwnVisitor(context);
      await serveBlankMapTiles(page);
      if (who !== 'visitor') await signInAs(page, world[who].email);
      for (const [name, path, opener, then] of phoneLayers(world, language)[who])
        await test.step(name, async () => {
          await page.setViewportSize({ width: 320, height: 640 });
          await page.goto(`${language.prefix}${path}`);
          await contentShown(page);
          await opener(page).click();
          await expect(page.locator(LAYER)).toBeVisible();
          await then?.(page);
          for (const [width, height] of [
            [320, 640],
            [390, 844],
          ] as const) {
            await page.setViewportSize({ width, height });
            expect.soft(await problems(page), `${name}, ${language.locale} ${width}px`).toEqual([]);
          }
          const { violations } = await new AxeBuilder({ page }).exclude('.leaflet-container').analyze();
          expect
            .soft(
              violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
              `axe: ${name}, ${language.locale}`,
            )
            .toEqual([]);
        });
    });

test.describe('what stands where on a phone', () => {
  test.beforeEach(async ({ page, context }) => {
    await asOwnVisitor(context);
    await serveBlankMapTiles(page);
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('the Map pill rides over the results and never over what follows them', async ({ page }) => {
    await page.goto('/c/tools');
    const pill = page.locator('[data-map-open]');
    await expect(pill).toBeInViewport();
    await page.waitForLoadState('networkidle');
    for (const target of ['#catalog-facts', '[data-site-footer] a[href^="mailto"]', '[data-site-footer]']) {
      const after = page.locator(target).first();
      await after.scrollIntoViewIfNeeded();
      const [a, b] = [await pill.boundingBox(), await after.boundingBox()];
      expect(a!.y + a!.height, `the pill ends above ${target}`).toBeLessThanOrEqual(b!.y);
    }
  });

  test('a single result starts on the left edge', async ({ page, browser }) => {
    const word = uniqueWord('single');
    await publishListing(browser, { title: `Drill ${word}` });
    await page.goto(`/search?q=${word}`);
    const card = page.locator('main article').first();
    await expect(card).toBeVisible();
    expect((await card.boundingBox())!.x).toBeCloseTo(20, 0);
  });

  test('a long conversation scrolls inside its frame: the newest line and the box to write in are on the screen', async ({
    page,
  }) => {
    await signInAs(page, world.renter.email);
    for (const [width, height] of [
      [320, 568],
      [390, 664],
      [430, 932],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto(`/ru/messages/${world.conversationId}`);
      const box = page.locator('[data-thread-open] form textarea');
      await expect(box).toBeVisible();
      await expect(box).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('log').locator('li').last()).toBeInViewport({ ratio: 0.9 });
      const [frame, form] = [
        (await page.locator('[data-thread-open]').boundingBox())!,
        (await page.locator('[data-thread-open] form').boundingBox())!,
      ];
      expect(form.y + form.height, `the form ends inside its frame at ${width}px`).toBeLessThanOrEqual(
        frame.y + frame.height,
      );
    }
  });

  test('a conversation stands on its newest line however it is opened, and who scrolled up stays there', async ({
    page,
    browser,
    baseURL,
  }) => {
    await signInAs(page, world.renter.email);
    const long = await longConversation(browser, baseURL, page.request);
    const log = page.getByRole('log');
    const box = page.locator('[data-thread-open] form textarea');
    const standsAtTheEnd = async (how: string) => {
      await expect(log.locator('li').last(), `${how}: the newest line`).toBeInViewport({ ratio: 0.9 });
      await expect(box, `${how}: the box to write in`).toBeInViewport({ ratio: 1 });
    };
    for (const [width, height] of [
      [320, 568],
      [390, 664],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const [name, id] of [
        ['short', world.conversationId],
        ['long', long],
      ] as const) {
        const row = page.locator(`main a[href$="/messages/${id}"]`);
        await page.goto('/ru/messages');
        await row.click();
        await standsAtTheEnd(`${name}, from the list at ${width}x${height}`);
        // The second time its lines are there at once, before the frame around them is measured.
        await page.locator('[data-thread-open] header a').first().click();
        await row.click();
        await standsAtTheEnd(`${name}, opened again at ${width}x${height}`);
        await page.goto(`/ru/messages/${id}`);
        await standsAtTheEnd(`${name}, by its address at ${width}x${height}`);
      }
    }
    // A draft of several lines takes its room from the log.
    await box.fill('1\n2\n3\n4');
    await standsAtTheEnd('while a long draft is written');
    const size = () => log.evaluate((element) => element.clientHeight);
    const before = await size();
    await log.evaluate((element) => (element.scrollTop = 300));
    await page.setViewportSize({ width: 390, height: 664 });
    await expect.poll(size).toBeLessThan(before);
    expect(await log.evaluate((element) => element.scrollTop), 'who reads older lines stays there').toBe(300);
    // A tablet is turned: the frame is measured anew, and at no moment is it as long as the whole conversation.
    await page.setViewportSize({ width: 1180, height: 820 });
    await log.evaluate((element) => (element.scrollTop = 300));
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(page.locator('[data-thread-open]')).toHaveAttribute('style', /--frame-h/);
    expect(await log.evaluate((element) => element.scrollTop), 'also when a tablet is turned').toBe(300);
  });

  test('a dialog opens whole where the page stands, and the page does not move', async ({ page }) => {
    for (const [who, path, name] of [
      ['owner', `/listings/${world.draftId}/edit?step=photos`, LANGUAGES[0].m.builder.preview.open],
      ['renter', `/listings/${world.listingId}`, dealsEn.report.listing],
      ['renter', '/settings/account', LANGUAGES[0].m.settings.security.delete.open],
    ] as const) {
      await signInAs(page, world[who].email);
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const opener = page.locator('main').getByRole('button', { name, exact: true }).first();
      await opener.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => scrollY);
      await opener.click();
      const dialog = page.locator('dialog[open]');
      await expect(dialog.getByRole('heading').first()).toBeInViewport({ ratio: 1 });
      await expect(dialog).toBeInViewport({ ratio: 0.99 });
      expect(await page.evaluate(() => scrollY), `${name}: the page stays where it was`).toBe(before);
    }
  });

  test('the booking box follows the price; a deal’s chat stands above its steps', async ({ page }) => {
    await page.goto(`/listings/${world.listingId}`);
    const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
    await expect(page.locator('#booking')).toBeVisible();
    expect(await top('#price')).toBeLessThan(await top('#booking'));
    expect(await top('#booking')).toBeLessThan(await top('#cancellation'));
    await signInAs(page, world.renter.email);
    await page.goto(`/bookings/${world.deals.active}`);
    await expect(page.locator('[data-deal-chat] form')).toBeVisible({ timeout: 20_000 });
    expect(await top('#deal-turn')).toBeLessThan(await top('#deal-chat'));
    expect(await top('#deal-chat')).toBeLessThan(await top('#deal-timeline'));
  });

  test('a first month without the fee: the row reads as its neighbours, the date stands whole', async ({
    page,
  }) => {
    await signInAs(page, world.renter.email);
    const path = phonePages(world).renter.find(([screen]) => screen === 'deal requested')![1];
    // The browser tests run without the free month (FEE_WELCOME_DAYS=0), so this deal was made with the fee.
    // Only its quote is changed on the way to the page: what is measured is the row, not how the fee is worked out.
    await page.route(`**/api/v1${path}`, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { booking: { quote: Record<string, unknown> } };
      Object.assign(body.booking.quote, { serviceFeeCents: 0, servicePromoUntil: rigaDay(30) });
      await route.fulfill({ response, json: body });
    });
    for (const { prefix } of LANGUAGES)
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${prefix}${path}`);
        const tag = page.locator('[data-fee-promo]').first();
        await expect(tag).toBeVisible();
        const row = await tag.evaluate((el) => {
          const fee = el.closest('dl > div')!;
          const rent = fee.previousElementSibling!;
          const x = (part: Element) => part.getBoundingClientRect();
          return {
            name: x(fee.querySelector('dt')!).left - x(rent.querySelector('dt')!).left,
            amount: x(fee.querySelector('dd')!).right - x(rent.querySelector('dd')!).right,
            lines: Math.round(x(el.firstElementChild!).height / parseFloat(getComputedStyle(el).lineHeight)),
          };
        });
        expect.soft(row, `${prefix || '/en'} at ${width}`).toEqual({ name: 0, amount: 0, lines: 1 });
      }
    // The page may be asking for the deal again as the test ends.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('an offer names its item in whole words; a place keeps its count beside it', async ({
    page,
    browser,
  }) => {
    const item = await publishListing(browser, { title: 'Divvietīgs kajaks ar ūdensnecaurlaidīgām somām' });
    await publishListing(browser, {
      title: 'Tālskatis ar statīvu putnu vērošanai',
      categorySlug: 'binoculars',
      fields: { city: 'Daugavpils', district: 'Jaunbūve' },
    });
    await signInAs(page, world.renter.email);
    const offer = await page.request.post(`/api/v1/listings/${item.id}/offers`, {
      data: { start: rigaDay(40), end: rigaDay(44), dailyCents: 1200 },
    });
    expect(offer.ok(), await offer.text()).toBe(true);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/lv/bookings');
      await expect(page.locator('[data-offer-card]').first()).toBeVisible();
      expect.soft(await problems(page), `my deals with an offer, ${width}px`).toEqual([]);

      await page.goto('/lv/c/binoculars');
      const places = page.locator('#catalog-facts-districts ~ ul li');
      await expect(places.first()).toBeVisible();
      const apart = await places.evaluateAll((all) =>
        all
          .filter((li) => {
            const [name, count] = [...li.children].map((el) => el.getBoundingClientRect());
            return count!.top >= name!.bottom - 1;
          })
          .map((li) => li.textContent),
      );
      expect.soft(apart, `a count under its place, ${width}px`).toEqual([]);
    }
  });
});
