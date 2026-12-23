import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import en from '../messages/en.json' with { type: 'json' };
import { asOwnVisitor, registerByApi } from './support/accounts';
import { publishListing, uniqueWord } from './support/catalog';
import { fontsReady, overflows } from './support/layout';
import { BAND, EDGE, LANGUAGES, PHONES, problems, TARGET } from './support/phone';

/**
 * The phone version of the approved design: on every phone width, in both themes and three languages, the
 * pages of the redesign stand on ONE left edge 20px from the screen's side, scroll only down, leave no empty band
 * over 96px, break no word inside, and everything to tap is at least 44 × 44px.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

let ownerId = '';
test.beforeAll(async ({ browser }) => {
  await publishListing(browser, { title: `Tent ${uniqueWord('phone')}` });
  // Long titles in the languages with the long words: a tile cuts them, the page must hold them.
  await publishListing(browser, {
    title: `Profesionāls betona perforators ar putekļu nosūcēju ${uniqueWord('phone')}`,
  });
  await publishListing(browser, {
    title: `Профессиональный перфоратор с пылеулавливателем ${uniqueWord('phone')}`,
  });
  ({ ownerId } = await publishListing(browser, { title: `Drill ${uniqueWord('phone')}` }));
});

/** A step of the sign-in flow as it stands after the ones before it (their state lives in this tab only). */
async function openStep(page: Page, prefix: string, step: 'code' | 'about') {
  await page.goto(`${prefix}/login`);
  await page.evaluate((state) => sessionStorage.setItem('yoyo:sign-in', JSON.stringify(state)), {
    email: 'anna.berzina@mail.lv',
    sentAt: Date.now(),
    ...(step === 'about' && { ticket: 'layout-only' }),
  });
  await page.goto(`${prefix}/login?step=${step}`);
}

for (const scheme of ['light', 'dark'] as const)
  for (const { locale, prefix, m } of LANGUAGES)
    for (const [width, height] of PHONES)
      test.describe(`${locale} ${scheme} at ${width}px`, () => {
        test.use({ viewport: { width, height }, colorScheme: scheme, hasTouch: true });
        test.beforeEach(async ({ context }) => asOwnVisitor(context));

        const check = (page: Page, screen: string) =>
          test.step(screen, async () => {
            expect.soft(await problems(page), `${screen}, ${locale} ${scheme} ${width}px`).toEqual([]);
          });

        test('home, How it works, FAQ, public profile, the menu: one edge, no bands, 44px targets', async ({
          page,
        }) => {
          for (const [screen, path] of [
            ['home', '/'],
            ['how it works', '/how-it-works'],
            ['faq', '/faq'],
            ['public profile', `/u/${ownerId}`],
          ] as const) {
            await page.goto(`${prefix}${path}`);
            await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
            await expect(page.locator('[data-profile-actions="loading"]')).toHaveCount(0);
            await check(page, screen);
          }
          await page.getByRole('button', { name: m.header.openMenu }).click();
          await expect(page.getByRole('dialog', { name: m.header.menu })).toBeVisible();
          await check(page, 'the menu');
        });

        test('every step of signing in, and your own profile: one edge, no bands, 44px targets', async ({
          page,
        }) => {
          const f = m.auth.flow;
          const h1 = (title: string) => page.getByRole('heading', { level: 1, name: title });
          await page.goto(`${prefix}/login`);
          await expect(h1(f.email.title)).toBeVisible();
          await check(page, 'email');
          await openStep(page, prefix, 'code');
          await expect(h1(f.code.title)).toBeVisible();
          await expect(page.getByLabel(f.code.label)).toBeVisible();
          await check(page, 'code');
          await openStep(page, prefix, 'about');
          await expect(page.getByLabel(f.about.firstName, { exact: true })).toBeVisible();
          await check(page, 'about you');
          await page.goto(`${prefix}/login/password`);
          await expect(h1(m.auth.login.title)).toBeVisible();
          await check(page, 'password');
          await page.goto(`${prefix}/register/password`);
          await expect(h1(m.auth.register.title)).toBeVisible();
          await check(page, 'sign up with a password');

          await registerByApi(page.request, { locale });
          await page.goto(`${prefix}/login?step=id`);
          await expect(h1(f.id.title)).toBeVisible();
          await expect(page.locator('[data-account-ready]')).toBeVisible();
          await check(page, 'ID offer');
          const me = (await (await page.request.get('/api/v1/me')).json()) as { user: { id: string } };
          await page.goto(`${prefix}/u/${me.user.id}`);
          await expect(page.locator('[data-first-steps]')).toBeVisible();
          await check(page, 'own profile');
          await page.getByRole('button', { name: new RegExp(`^${m.header.openMenu}`) }).click();
          await expect(page.getByRole('dialog', { name: m.header.menu })).toBeVisible();
          await check(page, 'the menu, signed in');
        });
      });

/**
 * The keyboard over the page (iOS, and Chrome on Android by default): the window keeps its height, only the
 * visual viewport shrinks. Browsers in tests have no such keyboard, so the visual viewport reports one.
 */
async function openKeyboard(page: Page, keyboard: number) {
  await page.evaluate((k) => {
    const vv = window.visualViewport!;
    Object.defineProperty(vv, 'height', { configurable: true, get: () => window.innerHeight - k });
    vv.dispatchEvent(new Event('resize'));
  }, keyboard);
}

test.describe('the keyboard in the sign-in flow', () => {
  // An iPhone with its bars, and the smallest phone.
  for (const [width, height, keyboard] of [
    [390, 664, 291],
    [320, 548, 253],
  ] as const) {
    test.describe(`${width}×${height}, a keyboard of ${keyboard}px`, () => {
      test.use({ viewport: { width, height }, hasTouch: true });
      const visible = height - keyboard;

      /** The active field and the main button, in the part of the screen the keyboard leaves. */
      const placed = (page: Page) =>
        page.evaluate(() => {
          const field = document.activeElement!.getBoundingClientRect();
          const button = document.querySelector('main form button[type="submit"]')!.getBoundingClientRect();
          return {
            top: field.top,
            bottom: field.bottom,
            button: button.bottom,
            both: button.bottom - field.top,
          };
        });

      for (const [screen, open, labels] of [
        ['email', (page: Page) => page.goto('/login'), [en.auth.fields.email]],
        ['code', (page: Page) => openStep(page, '', 'code'), [en.auth.flow.code.label]],
        [
          'about you',
          (page: Page) => openStep(page, '', 'about'),
          [en.auth.flow.about.firstName, en.auth.flow.about.lastName],
        ],
        [
          'password',
          (page: Page) => page.goto('/login/password'),
          [en.auth.fields.email, en.auth.fields.password],
        ],
      ] as const)
        for (const label of labels)
          test(`${screen}: with “${label}” active the field is in view, and the main button with it when both fit`, async ({
            page,
          }) => {
            await open(page);
            const field = page.getByLabel(label, { exact: true });
            await expect(field).toBeVisible();
            await field.focus();
            await openKeyboard(page, keyboard);
            await expect
              .poll(async () => {
                const at = await placed(page);
                const fieldIn = at.top >= 0 && at.bottom <= visible;
                const buttonIn = at.button <= visible;
                return fieldIn && (buttonIn || at.both > visible - 24);
              })
              .toBe(true);
            // Email, code and password: the field and the button do fit together, on both phones.
            if (!(screen === 'about you') && !(screen === 'password' && label === en.auth.fields.email))
              expect((await placed(page)).button).toBeLessThanOrEqual(visible);
          });
    });
  }
});

test('the first screen on a phone: the word fills it in two lines, the two ways in at the thumb', async ({
  page,
}) => {
  for (const [width, height] of [...PHONES, [390, 664]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await fontsReady(page);
    const at = await page.evaluate(() => {
      const mark = document.querySelector('[data-hero-wordmark]')!;
      const r = mark.getBoundingClientRect();
      const row = document.querySelector('[data-hero-actions]')!.getBoundingClientRect();
      const tops = new Set<number>();
      const walker = document.createTreeWalker(mark, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const line of range.getClientRects()) tops.add(Math.round(line.top));
      }
      const lines = tops.size;
      return {
        lines,
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        rowTop: row.top,
        rowBottom: row.bottom,
      };
    });
    const what = `${width}×${height} ${JSON.stringify(at)}`;
    expect(at.lines, what).toBe(2);
    expect(at.rowBottom, what).toBeLessThanOrEqual(height);
    expect(at.rowBottom, what).toBeGreaterThan(height - 48);
    expect(at.top - 72, what).toBeLessThanOrEqual(BAND);
    expect(at.rowTop - at.bottom, what).toBeGreaterThanOrEqual(12);
    expect(at.rowTop - at.bottom, what).toBeLessThanOrEqual(BAND);
    expect(Math.abs(at.left - (width - at.right)), what).toBeLessThanOrEqual(2);
  }
});

test('the calculator’s price has the page’s room at its sides on a phone', async ({ page }) => {
  for (const [width, height] of PHONES) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const pill = (await page.locator('[data-lend-card] [data-stepper]').boundingBox())!;
    expect(Math.abs(pill.x - EDGE)).toBeLessThanOrEqual(1);
    expect(Math.abs(pill.x + pill.width - (width - EDGE))).toBeLessThanOrEqual(1);
    const day = (await page.locator('[data-lend-day="1"]').boundingBox())!;
    expect(day.width).toBeGreaterThanOrEqual(TARGET);
    expect(day.height).toBeGreaterThanOrEqual(TARGET);
  }
});

for (const scheme of ['light', 'dark'] as const)
  test(`axe at 390, ${scheme}: home, How it works, FAQ, profile and the sign-in steps are clean`, async ({
    page,
    context,
  }) => {
    test.slow();
    await asOwnVisitor(context);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    const clean = async (screen: string) => {
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(page).toHaveTitle(/./);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect
        .soft(
          violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`),
          screen,
        )
        .toEqual([]);
    };
    for (const path of [
      '/',
      '/how-it-works',
      '/faq',
      `/u/${ownerId}`,
      '/login',
      '/login/password',
      '/register/password',
    ]) {
      await page.goto(path);
      await clean(path);
    }
    for (const step of ['code', 'about'] as const) {
      await openStep(page, '', step);
      await clean(step);
    }
  });

/** Pages of others that share the phone's gutter and 44px controls: their rows must still hold together. */
test.describe('rows of the neighbouring pages at 320px', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });
  test.beforeEach(async ({ context }) => asOwnVisitor(context));

  const middles = async (locators: Locator[]) =>
    Promise.all(
      locators.map(async (l) => {
        const box = (await l.boundingBox())!;
        return { y: Math.round(box.y + box.height / 2), w: box.width, h: box.height };
      }),
    );
  /** How many lines the text of a control takes. */
  const lines = (l: Locator) =>
    l.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.bottom);
      return tops.filter((y, i) => tops.findIndex((other) => Math.abs(other - y) < 8) === i).length;
    });

  for (const { locale, prefix, m } of LANGUAGES) {
    test(`${locale}: Photos, Map, Share and the heart of a listing stand on one row, 44px each`, async ({
      page,
      browser,
    }) => {
      const { id, slug } = await publishListing(browser, { title: `Ladder ${uniqueWord('row')}` });
      await page.goto(`${prefix}/listings/${id}-${slug}`);
      const bar = page.locator('main a[href="#photos"]').locator('xpath=ancestor::div[.//button][1]');
      const controls = await bar.locator('a, button').all();
      expect(controls).toHaveLength(4);
      const at = await middles(controls);
      for (const c of at) {
        expect(Math.abs(c.y - at[0]!.y)).toBeLessThanOrEqual(1);
        expect(c.w).toBeGreaterThanOrEqual(TARGET - 0.5);
        expect(c.h).toBeGreaterThanOrEqual(TARGET - 0.5);
      }
    });

    test(`${locale}: the builder keeps Preview and Next on one row, and the save label on one line`, async ({
      page,
    }) => {
      await registerByApi(page.request, { locale });
      await page.goto(`${prefix}/listings/new`);
      const b = m.builder;
      const preview = page.getByRole('button', { name: b.preview.open, exact: true });
      const next = page.getByRole('button', { name: new RegExp(`^${b.next}`) });
      const save = page.getByRole('button', { name: b.saveDraft, exact: true });
      await expect(preview).toBeVisible();
      await fontsReady(page);
      const [p, n] = await middles([preview, next]);
      expect(Math.abs(p!.y - n!.y)).toBeLessThanOrEqual(1);
      expect(await lines(save)).toBe(1);
      expect((await overflows(page)).map((o) => o.what)).toEqual([]);
    });
  }
});
