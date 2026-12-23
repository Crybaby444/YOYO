import { expect, test } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import lv from '../messages/lv.json' with { type: 'json' };
import ru from '../messages/ru.json' with { type: 'json' };
import { asOwnVisitor } from './support/accounts';
import { publishListing, uniqueWord, type Published } from './support/catalog';

/**
 * The listing says each thing once: one trust block under the title, "How to rent" in the
 * steps the home and How it works tell, one privacy line, and no line that only points at the booking box.
 */
const LANGS = { en: { m: en, prefix: '' }, lv: { m: lv, prefix: '/lv' }, ru: { m: ru, prefix: '/ru' } };

let item: Published;

test.beforeAll(async ({ browser }) => {
  item = await publishListing(browser, { title: `Drill ${uniqueWord('once')}` });
});

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

for (const [lang, { m, prefix }] of Object.entries(LANGS)) {
  test(`one trust block, shared steps, one privacy line in ${lang}`, async ({ page }) => {
    await page.goto(`${prefix}/listings/${item.id}-${item.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: item.title })).toBeVisible();

    await expect(page.locator('main [data-promise="contract"]')).toHaveCount(1);
    await expect(page.locator('main [data-promise="deposit"]')).toHaveCount(1);
    for (const gone of ['payAfterAccept', 'disputes', 'idChecked'])
      await expect(page.locator(`main [data-promise="${gone}"]`)).toHaveCount(0);

    const how = page.locator('#how');
    for (const step of Object.values(m.market.steps.rent)) await expect(how).toContainText(step.title);
    await expect(how.getByRole('link', { name: m.item.how.more })).toHaveAttribute(
      'href',
      `${prefix}/how-it-works`,
    );

    await expect(page.locator('#where')).toContainText(m.item.facts.placeNote);
    await expect(page.getByText(m.item.facts.placeNote)).toHaveCount(1);
    await expect(page.locator('#price a')).toHaveCount(0);
    await expect(page.locator('#cancellation')).toContainText(m.cancellation.note);
  });
}

test('at 1024 the renting steps are wide enough for whole Russian words', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto(`/ru/listings/${item.id}-${item.slug}`);
  const steps = page.locator('#how ol > li');
  await expect(steps).toHaveCount(4);
  // A clipped or broken word needs more room than its column has; two columns give it.
  expect((await steps.first().boundingBox())!.width).toBeGreaterThan(200);
});

test('a short message does not cover the phone bar that leads to the booking', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/listings/${item.id}`);
  const bar = page.locator('[data-book-bar="shown"]');
  await expect(bar).toBeVisible();
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Share/ })
    .first()
    .click();
  const message = page.getByRole('status').filter({ hasText: /\S/ }).locator('p');
  await expect(message).toBeVisible();
  // It rises into place: measured once it rests.
  await message.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const [toast, under] = [(await message.boundingBox())!, (await bar.boundingBox())!];
  expect(toast.y + toast.height).toBeLessThanOrEqual(under.y);
});
