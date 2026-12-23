import { expect, test } from '@playwright/test';
import en from '../messages/site/en.json' with { type: 'json' };
import lv from '../messages/site/lv.json' with { type: 'json' };
import ru from '../messages/site/ru.json' with { type: 'json' };
import { COOKIES_POLICY } from '../src/content/legal/cookies';
import { PRIVACY_POLICY } from '../src/content/legal/privacy';
import { TERMS } from '../src/content/legal/terms';

const LANGUAGES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;

for (const { locale, prefix, m } of LANGUAGES) {
  test.describe(`service pages in ${locale}`, () => {
    test('how it works is a page of its own: renting and lending, its own address and hreflang, no FAQPage data', async ({
      page,
    }) => {
      const response = await page.goto(`${prefix}/how-it-works`);
      // A page of its own again, no longer a redirect to What is Yoyo.
      expect(response?.status()).toBe(200);
      await expect(page).toHaveURL(new RegExp(`${prefix}/how-it-works$`));
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      // The title names Yoyo already, so the tab does not repeat it.
      await expect(page).toHaveTitle(m.pages.howItWorks.title);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.howItWorksPage.title);

      const url = `https://yoyo.rent${prefix}/how-it-works`;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
      for (const [lang, href] of [
        ['en', 'https://yoyo.rent/how-it-works'],
        ['lv', 'https://yoyo.rent/lv/how-it-works'],
        ['ru', 'https://yoyo.rent/ru/how-it-works'],
        ['x-default', 'https://yoyo.rent/how-it-works'],
      ]) {
        await expect(page.locator(`link[rel="alternate"][hreflang="${lang}"]`)).toHaveAttribute(
          'href',
          href!,
        );
      }
      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description).toBe(m.pages.howItWorks.description);

      // No FAQPage data here: the questions are described once, on /faq.
      const types = await page
        .locator('script[type="application/ld+json"]')
        .evaluateAll((els) => els.map((e) => JSON.parse(e.textContent ?? '{}')['@type']));
      expect(types).not.toContain('FAQPage');
      await expect(page.locator('main details').first()).toBeAttached();

      // Both parts are on the page; the switch scrolls to Lending and marks it.
      await expect(page.locator('section#rent')).toBeAttached();
      await expect(page.locator('section#lend')).toBeAttached();
      const sides = page.getByRole('navigation', { name: m.howItWorksPage.switchLabel });
      await sides.getByRole('link', { name: m.howItWorksPage.lend.tab, exact: true }).click();
      await expect(page).toHaveURL(/#lend$/);
      await expect(page.locator('section#lend h2')).toBeInViewport();
      await expect(sides.getByRole('link', { name: m.howItWorksPage.lend.tab, exact: true })).toHaveAttribute(
        'aria-current',
        'location',
      );
      await sides.getByRole('link', { name: m.howItWorksPage.rent.tab, exact: true }).click();
      await expect(page).toHaveURL(/#rent$/);
      await expect(page.locator('section#rent h2')).toBeInViewport();
      await expect(sides.getByRole('link', { name: m.howItWorksPage.rent.tab, exact: true })).toHaveAttribute(
        'aria-current',
        'location',
      );

      await expect(
        page.locator('section#lend').getByRole('link', { name: m.howItWorksPage.lend.cta }),
      ).toHaveAttribute('href', `${prefix}/listings/new`);
      // Every fact is filled in, never left as a {placeholder}.
      await expect(page.locator('main')).not.toContainText('{');
    });

    test('an address with #lend opens on Lending, marked on the switch', async ({ page }) => {
      await page.goto(`${prefix}/how-it-works#lend`);
      await expect(page.locator('section#lend h2')).toBeInViewport();
      await expect(
        page
          .getByRole('navigation', { name: m.howItWorksPage.switchLabel })
          .getByRole('link', { name: m.howItWorksPage.lend.tab }),
      ).toHaveAttribute('aria-current', 'location');
    });

    test('the footer leads to How it works; the header does not (owner, T-113)', async ({ page }) => {
      await page.goto(`${prefix}/faq`);
      await expect(page.locator('header[data-site-header] a[href$="/how-it-works"]')).toHaveCount(0);
      await page
        .locator('footer[data-site-footer]')
        .getByRole('link', { name: m.footer.links.howItWorks, exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/how-it-works$`));
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.howItWorksPage.title);
      await expect(page.locator('section#rent')).toBeAttached();
    });
  });

  test.describe(`FAQ in ${locale}`, () => {
    test('every question is on the page and in the FAQPage data, in this language', async ({ page }) => {
      await page.goto(`${prefix}/faq`);
      await expect(page.getByRole('heading', { level: 1, name: m.faq.title })).toBeVisible();
      // Every question once, in the order of the stages of a deal.
      const questions = Object.values(m.faq.questions);
      await expect(page.locator('main details')).toHaveCount(questions.length);

      const data = JSON.parse(
        (await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}',
      );
      expect(data['@type']).toBe('FAQPage');
      expect(data.mainEntity).toHaveLength(questions.length);
      expect(data.mainEntity.map((entry: { name: string }) => entry.name)).toEqual(
        questions.map((item) => item.q),
      );
      expect(data.mainEntity[0].acceptedAnswer.text).toBe(questions[0]!.a);
      expect(data.url).toBe(`https://yoyo.rent${prefix}/faq`);

      // The stages as anchors, then the page's own "Before you write" over the address at its foot; the site
      // footer has no such line any more (owner), only the address.
      const topics = page.getByRole('navigation', { name: m.faq.navLabel });
      await expect(topics.getByRole('link')).toHaveText(
        Object.values(m.faq.groups).map((group) => group.title),
      );
      await topics.getByRole('link', { name: m.faq.groups.disputes.title }).click();
      await expect(page).toHaveURL(/#topic-disputes$/);
      await expect(page.locator('#topic-disputes')).toBeInViewport();
      await expect(page.getByRole('main').locator('aside a[href="#topics"]')).toBeVisible();
      const footer = page.locator('footer[data-site-footer]');
      await expect(footer.locator('[data-before-you-write]')).toHaveCount(0);
      await expect(footer.getByRole('link', { name: 'support@yoyo.rent' })).toBeVisible();
    });
  });
}

test('a FAQ answer opens from the keyboard, and a link to a question opens it', async ({ page }) => {
  await page.goto('/faq#deposit');
  await expect(page.locator('details#deposit')).toHaveAttribute('open', '');
  await expect(page.getByText(en.faq.questions.deposit.a)).toBeVisible();

  const summary = page.locator('details#who > summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(en.faq.questions.who.a)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText(en.faq.questions.who.a)).toBeHidden();
});

for (const { locale, prefix } of LANGUAGES) {
  for (const [path, doc] of [
    ['/terms', TERMS[locale]],
    ['/privacy', PRIVACY_POLICY[locale]],
    ['/cookies', COOKIES_POLICY[locale]],
  ] as const) {
    test(`${prefix}${path}: the whole document with its contents`, async ({ page }) => {
      const response = await page.goto(`${prefix}${path}`);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: doc.title })).toBeVisible();
      const contents = page.getByRole('navigation', {
        name: LANGUAGES.find((l) => l.locale === locale)!.m.legal.contents,
      });
      await expect(contents.getByRole('link')).toHaveCount(doc.sections.length);
      for (const section of doc.sections) {
        await expect(page.locator(`h2#${section.id}`)).toHaveText(section.heading);
      }
      await expect(page.locator('main')).not.toContainText('{operator}');
      // A section link moves to that section.
      const last = doc.sections.at(-1)!;
      await contents.getByRole('link', { name: last.heading }).click();
      await expect(page).toHaveURL(new RegExp(`#${last.id}$`));
      await expect(page.locator(`h2#${last.id}`)).toBeInViewport();
    });
  }
}
