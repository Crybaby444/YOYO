import { expect, test } from '@playwright/test';
import { fontsReady } from './support/layout';
import { phoneWorld, signInAs, type PhoneWorld } from './support/phone-world';

/** Three places where a long word left its box on a laptop: each is measured on the letters. */
let world: PhoneWorld;
test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  world = await phoneWorld(browser, baseURL!);
});

for (const width of [1024, 1440]) {
  test(`the builder's step list keeps every name before its tick at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signInAs(page, world.owner.email);
    for (const prefix of ['', '/lv', '/ru']) {
      await page.goto(`${prefix}/listings/${world.draftId}/edit?step=price`);
      const steps = page.locator('nav ol > li');
      await expect(steps).toHaveCount(6);
      await fontsReady(page);
      const over = await steps.evaluateAll((items) =>
        items.flatMap((item) => {
          const right = item.getBoundingClientRect().right;
          const mark = [...item.querySelectorAll('svg')].at(-1)?.getBoundingClientRect();
          const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
          const out: string[] = [];
          if (mark && mark.right > right + 1) out.push(`tick of ${item.textContent}`);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (node.parentElement!.closest('.sr-only')) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            const box = range.getBoundingClientRect();
            if (box.width > 1 && box.right > (mark && mark.width > 1 ? mark.left : right) + 0.5)
              out.push(`${node.textContent}`);
          }
          return out;
        }),
      );
      expect(over, prefix || '/en').toEqual([]);
    }
  });

  test(`the builder's calendar prints no weekday or day over another at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signInAs(page, world.owner.email);
    for (const prefix of ['', '/lv', '/ru']) {
      await page.goto(`${prefix}/listings/${world.draftId}/edit?step=place`);
      await expect(page.getByRole('grid').first()).toBeVisible();
      await fontsReady(page);
      const over = await page.locator('table[role="grid"] tr').evaluateAll((rows) =>
        rows.flatMap((row) => {
          const boxes = [...row.querySelectorAll('abbr, button')].map((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return { box: range.getBoundingClientRect(), text: el.textContent };
          });
          return boxes
            .slice(1)
            .flatMap(({ box, text }, i) =>
              box.left < boxes[i]!.box.right + 1 && box.top < boxes[i]!.box.bottom
                ? [`${boxes[i]!.text}/${text}`]
                : [],
            );
        }),
      );
      expect(over, prefix || '/en').toEqual([]);
    }
  });

  test(`a deal's deposit amount stands on the line of its name at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signInAs(page, world.renter.email);
    for (const prefix of ['', '/lv', '/ru'])
      for (const state of ['requested', 'paid', 'completed'] as const) {
        await page.goto(`${prefix}/bookings/${world.deals[state]}`);
        const row = page.locator('dl > div', { has: page.locator('[data-deposit-state]') });
        await expect(row).toBeVisible();
        const { apart, right, card } = await row.evaluate((el) => {
          const box = (node: Node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect();
          };
          // The word itself, not its whole cell: the deposit's state may wrap under the word.
          const [word, amount] = [box(el.querySelector('dt')!.firstChild!), box(el.querySelector('dd')!)];
          return {
            apart: Math.abs(amount.top + amount.height / 2 - (word.top + word.height / 2)),
            right: amount.right,
            card: el.getBoundingClientRect().right,
          };
        });
        expect(apart, `${prefix} ${state}: on the word's line`).toBeLessThanOrEqual(1);
        expect(Math.abs(right - card), `${prefix} ${state}: at the right edge`).toBeLessThanOrEqual(1);
      }
  });
}
