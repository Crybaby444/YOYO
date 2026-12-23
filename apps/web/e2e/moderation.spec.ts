import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import admin from '../messages/admin/en.json' with { type: 'json' };
import deals from '../messages/deals/en.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { readyListingByApi, serveBlankMapTiles, signInAsAdmin, submitByApi } from './support/listings';

const r = admin.admin.reports;
const report = deals.report;

test.beforeEach(async ({ context }) => {
  await asOwnVisitor(context);
});

/** The open reports are shared by every test; walk their pages to the card about `title`. */
async function openReport(page: Page, title: string) {
  for (let number = 1; number <= 50; number++) {
    await page.goto(number === 1 ? '/admin/reports' : `/admin/reports?page=${number}`);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(r.title) })).toBeVisible();
    await expect(page.getByRole('article').first().or(page.getByText(r.empty))).toBeVisible();
    const card = page.getByRole('article').filter({ has: page.getByRole('link', { name: title }) });
    if (await card.count()) return card;
    const next = page.getByRole('button', { name: new RegExp(admin.admin.common.next) });
    if (!(await next.count()) || (await next.isDisabled())) break;
  }
  throw new Error(`no open report about "${title}"`);
}

test('an ordinary user sees no access, and the admin API is never asked', async ({ page }) => {
  await registerByApi(page.request);
  const asked: string[] = [];
  page.on('request', (request) => request.url().includes('/api/v1/admin/') && asked.push(request.url()));
  await page.goto('/admin/reports');
  await expect(page.getByRole('heading', { level: 1, name: en.noAccess.title })).toBeVisible();
  // The admin has no site header (owner, 2026-11-16): the way out is the page's own button.
  await page.getByRole('link', { name: en.noAccess.back }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('button', { name: /^Account menu/ }).click();
  await expect(page.getByRole('menuitem', { name: en.header.moderation })).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('published with no review, reported, taken down by a moderator, fixed and live again', async ({
  page,
  browser,
  baseURL,
}) => {
  // Three people in three browsers (owner, reporter, moderator): longer than one default timeout.
  test.slow();
  const title = `Electric scooter ${Date.now()}`;
  await registerByApi(page.request);
  await serveBlankMapTiles(page);
  const listing = await readyListingByApi(page.request, title);
  await submitByApi(page.request, listing.id);

  // Live at once: anyone sees it, nobody approved it.
  const live = await page.request.get(`/api/v1/catalog/listings/${listing.id}`);
  expect(((await live.json()) as { item: { available: boolean } }).item.available).toBe(true);

  // Someone else reports it from its page.
  const reporter = await browser.newContext({ baseURL });
  await asOwnVisitor(reporter);
  const reporterPage = await reporter.newPage();
  await registerByApi(reporterPage.request);
  await reporterPage.goto(`/listings/${listing.id}`);
  const dialog = reporterPage.getByRole('dialog', { name: report.title });
  // The button acts once the page knows who is signed in: click until the dialog opens.
  await expect(async () => {
    await reporterPage.getByRole('button', { name: report.listing }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole('radio', { name: report.reason.MISLEADING }).check({ force: true });
  await dialog.getByLabel(report.note).fill('The photo shows a bicycle, not a scooter.');
  await dialog.getByRole('button', { name: report.send }).click();
  await expect(dialog.getByRole('status')).toHaveText(report.sent);
  await reporter.close();

  // The moderator finds it in the reports queue and takes the listing down with a reason.
  const moderator = await browser.newContext({ baseURL });
  await asOwnVisitor(moderator);
  const adminPage = await moderator.newPage();
  await signInAsAdmin(adminPage);
  const card = await openReport(adminPage, title);
  await expect(card.getByText('The photo shows a bicycle, not a scooter.')).toBeVisible();
  await card.getByLabel(r.resolution).fill('The photo shows a bicycle, not a scooter.');
  await card.getByRole('button', { name: r.takeDown }).click();
  await expect(adminPage.getByRole('status').filter({ hasText: r.takenDown })).toBeVisible();
  await moderator.close();

  // The owner sees the reason, fixes the title and publishes again: live at once.
  await page.goto('/dashboard/lending');
  const mine = page.getByRole('article').filter({ hasText: title });
  await expect(mine.getByText('The photo shows a bicycle, not a scooter.')).toBeVisible();
  // The "…" menu opens over the reason, not under its words.
  await mine.locator('button[aria-haspopup="menu"]').click();
  const menu = mine.getByRole('menu');
  await expect(menu).toBeVisible();
  const covered = await menu.evaluate((el) => {
    el.scrollIntoView({ block: 'center' });
    const box = el.getBoundingClientRect();
    const words: string[] = [];
    for (let x = box.left + 4; x < box.right - 4; x += 8)
      for (let y = box.top + 4; y < box.bottom - 4; y += 8) {
        const top = document.elementFromPoint(x, y);
        if (!el.contains(top)) words.push(top?.textContent?.slice(0, 40) ?? 'nothing');
      }
    return [...new Set(words)];
  });
  expect(covered).toEqual([]);
  await page.keyboard.press('Escape');
  await mine.getByRole('link', { name: en.myListings.fix }).click();
  await expect(page.getByRole('region', { name: en.listingStatus.REJECTED })).toContainText(
    'The photo shows a bicycle',
  );
  await page.getByLabel(en.builder.basics.title).fill(`${title}, fixed`);
  await expect(page.getByText(en.builder.save.saved)).toBeVisible();
  await page
    .getByRole('link', { name: /Rules & publish/ })
    .first()
    .click();
  await page.getByRole('button', { name: en.builder.submit.send }).click();
  await expect(page).toHaveURL(/\/u\/[^/?]+\?tab=items$/);
  await expect(page.getByRole('article').filter({ hasText: `${title}, fixed` })).toHaveAttribute(
    'data-status',
    'PUBLISHED',
  );
});
