import { expect, test, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { fixture, readyListingByApi, serveBlankMapTiles } from './support/listings';

const b = en.builder;
const p = b.photos;

test.beforeEach(async ({ context, page }) => {
  await asOwnVisitor(context);
  await serveBlankMapTiles(page);
});

/** Picks files with the step's own file input (the "Choose photos" button is its label). */
async function choosePhotos(page: Page, ...names: string[]) {
  await page.getByLabel(p.choose).setInputFiles(names.map(fixture));
}

async function uploadThroughCrop(page: Page, name: string, how: 'crop' | 'whole') {
  await choosePhotos(page, name);
  const dialog = page.getByRole('dialog', { name: b.crop.title });
  await expect(dialog.getByRole('img', { name: b.crop.area })).toBeVisible();
  if (how === 'crop') {
    await dialog.getByRole('button', { name: b.crop.rotateRight }).click();
    await dialog.getByRole('img', { name: b.crop.area }).focus();
    await page.keyboard.press('+');
    await dialog.getByRole('button', { name: b.crop.apply }).click();
  } else {
    await dialog.getByRole('button', { name: b.crop.whole }).click();
  }
  await expect(dialog).toBeHidden();
}

test.describe('photos', () => {
  test('crop, upload, reorder with the keyboard; the order survives a reload', async ({ page }) => {
    await registerByApi(page.request);
    await page.goto('/listings/new');

    await uploadThroughCrop(page, 'item.jpg', 'crop');
    await expect(page.getByRole('img', { name: 'Photo 1 of 1' })).toBeVisible();
    // The first photo created the draft: the address is now the listing's own.
    await expect(page).toHaveURL(/\/listings\/[^/]+\/edit$/);

    await uploadThroughCrop(page, 'item-2.jpg', 'whole');
    await expect(page.getByRole('img', { name: 'Photo 2 of 2' })).toBeVisible();
    const second = await page.getByRole('img', { name: 'Photo 2 of 2' }).getAttribute('src');

    await page.getByRole('button', { name: 'Move photo 2' }).focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Space');
    await expect(
      page.getByRole('status').filter({ hasText: 'Photo dropped at position 1 of 2.' }),
    ).toBeAttached();
    await expect(page.getByRole('status').filter({ hasText: p.coverChanged })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('img', { name: 'Photo 1 of 2' })).toHaveAttribute('src', second!);
  });

  test('every photo holds its own two buttons, at each width of the middle column (T-137)', async ({
    page,
  }) => {
    await registerByApi(page.request);
    await page.goto('/listings/new');
    for (const [i, name] of ['item.jpg', 'item-2.jpg', 'item.jpg'].entries()) {
      await uploadThroughCrop(page, name, 'whole');
      await expect(page.getByRole('img', { name: `Photo ${i + 1} of ${i + 1}` })).toBeVisible();
    }
    for (const width of [390, 768, 1024, 1180, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const out = await page.locator('[data-photo-id]').evaluateAll((tiles) =>
        tiles.flatMap((tile) => {
          const own = tile.getBoundingClientRect();
          return [...tile.querySelectorAll('button')]
            .filter((button) => button.getBoundingClientRect().left < own.left)
            .map((button) => button.getAttribute('aria-label'));
        }),
      );
      expect(out, `${width}px`).toEqual([]);
    }
  });

  test('a file that is not a photo is refused with a plain reason', async ({ page }) => {
    await registerByApi(page.request);
    await page.goto('/listings/new');
    await choosePhotos(page, 'not-a-photo.jpg');
    await expect(
      page.getByRole('alert').filter({ hasText: `not-a-photo.jpg: ${en.errors.UNSUPPORTED_MEDIA}` }),
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('without photo storage on the server the step says so and the rest still saves', async ({ page }) => {
    await registerByApi(page.request);
    // This e2e API stores photos on disk; answer like a deployment without storage would.
    await page.route('**/api/v1/listings/*/photos', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'STORAGE_DISABLED', message: 'Photo storage is not configured' },
        }),
      }),
    );
    await page.goto('/listings/new');
    await uploadThroughCrop(page, 'item.jpg', 'whole');
    await expect(page.getByRole('alert').filter({ hasText: p.storageOff })).toBeVisible();
    await expect(page.getByLabel(p.choose)).toBeDisabled();

    await page.getByRole('link', { name: /Basics/ }).click();
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().includes('/api/v1/listings/'),
    );
    await page.getByLabel(b.basics.title).fill('Camping tent for four');
    await expect(page.getByText(b.save.saving)).toBeVisible();
    expect((await saved).status()).toBe(200);
    await expect(page.getByText(b.save.saved)).toBeVisible();
    await page.reload();
    await page.getByRole('link', { name: /Basics/ }).click();
    await expect(page.getByLabel(b.basics.title)).toHaveValue('Camping tent for four');
  });
});

test('two fields stand side by side only where each has room, and then on one line (T-137)', async ({
  page,
}) => {
  await registerByApi(page.request);
  const { id } = await readyListingByApi(page.request);
  for (const width of [1024, 1440])
    for (const step of ['basics', 'attributes', 'price']) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/listings/${id}/edit?step=${step}`);
      const fields = page
        .getByRole('region', { name: b.steps[step as 'price'] })
        .locator('input[type="text"], input:not([type]), [role="combobox"]');
      await expect(fields.first()).toBeVisible();
      const bad = await fields.evaluateAll((all) => {
        const boxes = all.map((el) => ({
          box: el.getBoundingClientRect(),
          name: el.getAttribute('aria-label') ?? el.id,
        }));
        return boxes.flatMap(({ box, name }, i) =>
          boxes.slice(i + 1).flatMap((other) => {
            const apart = Math.abs(other.box.top - box.top);
            const beside = other.box.left >= box.right || box.left >= other.box.right;
            return beside && apart > 1 && apart < box.height ? [`${name} / ${other.name}: ${apart}px`] : [];
          }),
        );
      });
      expect(bad, `${step} at ${width}`).toEqual([]);
    }
});

test.describe('where and when', () => {
  test('address search sets the point, the city and the district; days are marked with the keyboard', async ({
    page,
  }) => {
    await registerByApi(page.request);
    await page.goto('/listings/new?step=place');

    const search = page.getByRole('combobox', { name: b.place.search });
    await search.fill('Brīvības iela 1');
    await page.getByRole('option', { name: /Brīvības iela 1/ }).click();
    await expect(page).toHaveURL(/\/listings\/[^/]+\/edit\?step=place$/);
    // No map and no city / district fields when the address gives both (owner, 2026-12-10).
    await expect(page.getByRole('region', { name: b.place.map })).toHaveCount(0);
    await expect(page.locator('.leaflet-container')).toHaveCount(0);
    await expect(page.getByLabel(b.place.city)).toHaveCount(0);
    await expect(page.getByLabel(b.place.district)).toHaveCount(0);

    const grid = page.getByRole('grid').first();
    const datesSaved = page.waitForResponse(
      (r) => r.url().endsWith('/unavailability') && r.request().method() === 'PUT',
    );
    await grid.locator('button[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+Enter');
    await expect(page.getByRole('list', { name: b.calendar.list }).getByRole('listitem')).toHaveCount(1);

    expect((await datesSaved).status()).toBe(200);
    await expect(page.getByText(b.save.saved)).toBeVisible();
    const id = /\/listings\/([^/]+)\/edit/.exec(page.url())![1]!;
    const { listing: saved } = (await (await page.request.get(`/api/v1/listings/${id}`)).json()) as {
      listing: { city: string; district: string; lat: number | null };
    };
    expect(saved).toMatchObject({ city: 'Rīga', district: 'Centrs' });
    expect(saved.lat).not.toBeNull();

    await page.reload();
    // The place found is shown back in the search field, district first.
    await expect(page.getByRole('combobox', { name: b.place.search })).toHaveValue('Centrs, Rīga');
    await expect(page.getByRole('list', { name: b.calendar.list }).getByRole('listitem')).toHaveCount(1);
    // The exact point is never part of the preview.
    const html = await page.getByRole('figure', { name: b.preview.label }).innerHTML();
    expect(html).not.toMatch(/56[.,]9|23[.,]7|24[.,]1/);
  });
});

test.describe('publish', () => {
  test('a new owner goes through every step and publishes: the listing is live at once, no review', async ({
    page,
  }) => {
    await registerByApi(page.request);
    await page.goto('/listings/new');

    await uploadThroughCrop(page, 'item.jpg', 'whole');
    await expect(page.getByRole('img', { name: 'Photo 1 of 1' })).toBeVisible();

    await page.getByRole('button', { name: b.next, exact: true }).click();
    await page.getByLabel(b.basics.title).fill('PlayStation 5 with two controllers');
    // Category and subcategory are dropdowns with search since the redesign (owner).
    await page.getByRole('combobox', { name: b.basics.category, exact: true }).click();
    await page.getByRole('option', { name: 'Electronics' }).click();
    await page.getByRole('combobox', { name: b.basics.subcategory }).click();
    await page.getByRole('option', { name: 'Game consoles' }).click();
    // The pill (its label) as a person taps it; the radio itself is visually hidden.
    const likeNew = page.getByRole('radio', { name: en.listingCondition.LIKE_NEW });
    await page.locator('label').filter({ has: likeNew }).click();
    await expect(likeNew).toBeChecked();
    await page
      .getByLabel(b.basics.description)
      .fill('A PS5 with two controllers and three games, ready for a weekend of play.');

    await page.getByRole('button', { name: b.next, exact: true }).click();
    // The site's own selects (components/ui/Select): open each and take its first option.
    const details = page.locator('main [role="combobox"][aria-haspopup="listbox"]');
    for (const select of await details.all()) {
      await select.click();
      await page.getByRole('listbox').getByRole('option').first().click();
    }
    await page.getByLabel(/^Controllers/).fill('2');

    await page.getByRole('button', { name: b.next, exact: true }).click();
    await page.getByLabel(b.price.daily).fill('15');
    await page.getByLabel(b.price.deposit).fill('100');

    await page.getByRole('button', { name: b.next, exact: true }).click();
    await page.getByRole('combobox', { name: b.place.search }).fill('Brīvības iela 1');
    await page.getByRole('option', { name: /Brīvības iela 1/ }).click();
    // Only the address field since the redesign (owner, B2): city and district come from it.
    await expect(page.getByText(b.place.pointSet.replace('{place}', 'Rīga, Centrs'))).toBeVisible();

    await page.getByRole('button', { name: b.next, exact: true }).click();
    // Only the owner's own rules, no ready-made ones (owner).
    await expect(page.getByRole('checkbox', { name: en.listingRules.ID_AT_PICKUP })).toHaveCount(0);
    await page.getByRole('button', { name: b.rules.add }).click();
    await page
      .getByLabel(new RegExp(`^${b.rules.customLabel.replace('{number}', '1')}`))
      .fill('Return it charged, please.');

    // Rules is the last step: what is left and Publish stand under it.
    await expect(page.getByText(b.submit.ready)).toBeVisible();
    const last = page.getByRole('region', { name: b.submit.title, exact: true });
    await expect(last.getByText(b.submit.intro)).toBeVisible();
    await expect(last).not.toContainText(/review/i);
    await page.getByRole('button', { name: b.submit.send }).click();

    await expect(page).toHaveURL(/\/u\/[^/?]+\?tab=items$/);
    await expect(page.getByText(b.submit.sent)).toBeVisible();
    const { items } = (await (await page.request.get('/api/v1/me/listings')).json()) as {
      items: { id: string; status: string; title: string }[];
    };
    expect(items).toEqual([
      expect.objectContaining({ status: 'PUBLISHED', title: 'PlayStation 5 with two controllers' }),
    ]);
    const { listing } = (await (await page.request.get(`/api/v1/listings/${items[0]!.id}`)).json()) as {
      listing: { city: string; district: string; rules: { preset: string[]; custom: string[] } };
    };
    expect(listing).toMatchObject({
      city: 'Rīga',
      district: 'Centrs',
      rules: { preset: [], custom: ['Return it charged, please.'] },
    });
    // In the catalog right away, for anyone.
    const shown = await page.request.get(`/api/v1/catalog/listings/${items[0]!.id}`);
    expect(((await shown.json()) as { item: { available: boolean } }).item.available).toBe(true);
    // My items: marked live, with no "in review" anywhere.
    const card = page.getByRole('article').filter({ hasText: 'PlayStation 5 with two controllers' });
    await expect(card).toHaveAttribute('data-status', 'PUBLISHED');
    await expect(page.getByRole('main')).not.toContainText(/in review/i);
  });

  test('a change saved in another tab stops this one instead of being overwritten', async ({
    page,
    context,
  }) => {
    await registerByApi(page.request);
    const { createListingByApi } = await import('./support/listings');
    const listing = await createListingByApi(page.request, { title: 'Camping tent' });
    await page.goto(`/listings/${listing.id}/edit?step=basics`);
    await expect(page.getByLabel(b.basics.title)).toHaveValue('Camping tent');

    const other = await context.newPage();
    await serveBlankMapTiles(other);
    await other.goto(`/listings/${listing.id}/edit?step=basics`);
    await other.getByLabel(b.basics.title).fill('Camping tent for four');
    await expect(other.getByText(b.save.saved)).toBeVisible();

    await page.getByLabel(b.basics.title).fill('Camping tent, two people');
    await expect(page.getByRole('alert').filter({ hasText: b.conflict.title })).toBeVisible();
    await page.getByRole('button', { name: b.conflict.reload }).click();
    await expect(page.getByLabel(b.basics.title)).toHaveValue('Camping tent for four');
  });
});
