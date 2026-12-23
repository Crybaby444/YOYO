import { expect, test } from '@playwright/test';
import en from '../messages/site/en.json' with { type: 'json' };
import lv from '../messages/site/lv.json' with { type: 'json' };
import ru from '../messages/site/ru.json' with { type: 'json' };
import { publishListing, uniqueWord } from './support/catalog';

const SITE = 'https://yoyo.rent';
const LANGUAGES = [
  { locale: 'en', prefix: '', m: en },
  { locale: 'lv', prefix: '/lv', m: lv },
  { locale: 'ru', prefix: '/ru', m: ru },
] as const;
const PAGES = [
  ['/', 'home'],
  ['/how-it-works', 'howItWorks'],
  ['/faq', 'faq'],
  ['/terms', 'terms'],
  ['/privacy', 'privacy'],
  ['/cookies', 'cookies'],
] as const;

const at = (prefix: string, path: string) => (path === '/' ? prefix || '/' : `${prefix}${path}`);
/** Absolute address as the site writes it: the English home page is the bare origin. */
const abs = (prefix: string, path: string) => `${SITE}${at(prefix, path)}`.replace(/\/$/, '');

for (const { locale, prefix, m } of LANGUAGES) {
  for (const [path, key] of PAGES) {
    test(`${at(prefix, path)}: title, description, canonical, hreflang and a preview image`, async ({
      page,
      request,
    }) => {
      await page.goto(at(prefix, path));
      const meta = m.pages[key];
      // A title that names Yoyo already is not followed by the brand again.
      await expect(page).toHaveTitle(/\bYoyo\b/.test(meta.title) ? meta.title : `${meta.title} · Yoyo`);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', meta.description);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', abs(prefix, path));

      const hreflang = await page
        .locator('link[rel="alternate"][hreflang]')
        .evaluateAll((links) =>
          Object.fromEntries(links.map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')])),
        );
      expect(hreflang).toEqual({
        en: abs('', path),
        lv: abs('/lv', path),
        ru: abs('/ru', path),
        'x-default': abs('', path),
      });

      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
        'content',
        { en: 'en_US', lv: 'lv_LV', ru: 'ru_RU' }[locale],
      );
      const image = await page.locator('meta[property="og:image"]').getAttribute('content');
      expect(image).toMatch(new RegExp(`^${SITE}/`));
      const response = await request.get(image!.replace(SITE, ''));
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toBe('image/png');
    });
  }
}

test('sitemap.xml is an index; its pages sitemap lists every page in every language with alternates', async ({
  request,
}) => {
  const index = await request.get('/sitemap.xml');
  expect(index.status()).toBe(200);
  const indexXml = await index.text();
  expect(indexXml).toContain('<sitemapindex');
  expect(indexXml).toContain(`<loc>${SITE}/sitemap-pages.xml</loc>`);
  expect(indexXml).toContain(`<loc>${SITE}/sitemap-categories.xml</loc>`);
  expect(indexXml).toContain(`<loc>${SITE}/sitemap-listings.xml</loc>`);

  const response = await request.get('/sitemap-pages.xml');
  expect(response.status()).toBe(200);
  const xml = await response.text();
  expect(xml.match(/<url>/g)).toHaveLength(18);
  expect(xml).not.toContain('what-is-yoyo');
  expect(xml).toContain(`<loc>${SITE}/lv/faq</loc>`);
  expect(xml).toContain(`hreflang="ru" href="${SITE}/ru/privacy"`);
});

test('robots.txt allows the site, keeps the API out and names the sitemap', async ({ request }) => {
  const text = await (await request.get('/robots.txt')).text();
  expect(text).toContain('Allow: /');
  expect(text).toContain('Disallow: /api/');
  expect(text).toContain(`Sitemap: ${SITE}/sitemap.xml`);
});

test('the home page describes Yoyo as an Organization and a WebSite', async ({ page }) => {
  await page.goto('/');
  const data = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.flatMap((s) => [JSON.parse(s.textContent ?? 'null')].flat()));
  const types = data.map((item: { '@type': string }) => item['@type']);
  expect(types).toEqual(expect.arrayContaining(['Organization', 'WebSite']));
  expect(data.find((item: { '@type': string }) => item['@type'] === 'Organization')).toMatchObject({
    name: 'Yoyo',
    email: 'support@yoyo.rent',
  });
});

test('the site has an icon', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="icon"]').first().getAttribute('href');
  expect((await request.get(href!)).status()).toBe(200);
});

test('llms.txt explains Yoyo for AI assistants and lists the categories', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('text/plain');
  const text = await res.text();
  expect(text.startsWith('# Yoyo\n')).toBe(true);
  expect(text).toContain('/how-it-works)');
  expect(text).not.toContain('what-is-yoyo');
  expect(text).toMatch(/## Catalog\n\n- \[/);
});

test('a category page gives search engines its breadcrumb trail', async ({ page }) => {
  await page.goto('/c');
  const trails = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((els) =>
      els.map((e) => JSON.parse(e.textContent ?? '{}')).filter((d) => d['@type'] === 'BreadcrumbList'),
    );
  expect(trails).toHaveLength(1);
  expect(trails[0].itemListElement.map((i: { name: string }) => i.name)).toEqual(['Home', 'Catalog']);
});

test('a category page: a search title for the whole Baltics, and a description that fits a result', async ({
  page,
  browser,
}) => {
  await publishListing(browser, { title: `Drill ${uniqueWord('seo')}` });
  const site = (await import('../messages/site/en.json', { with: { type: 'json' } })).default;
  await page.goto('/c/tools');
  await expect(page).toHaveTitle('Tool rental in the Baltics · Yoyo');
  const intro = site.categoryIntro.roots.tools;
  // How many items from what price where, then what the category is for, ≤ 160 characters.
  const description = (await page.locator('meta[name="description"]').getAttribute('content')) ?? '';
  expect(description).toMatch(/^\d+ items? to rent from €[\d.,]+ a day, from people in Latvia\. /);
  expect(description).toContain(intro.split('. ')[0]!);
  expect(description.length).toBeLessThanOrEqual(160);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description);
  // The intro is for search engines only (owner, 2026-12-10), and there is no rules block.
  await expect(page.getByText(intro)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: /^Renting .* on Yoyo$/ })).toHaveCount(0);
  // Filtered to a city, the title names the city (not indexed, but read in tabs and previews).
  await page.goto('/lv/c/instrumenti?city=riga');
  await expect(page).toHaveTitle(/^Instrumentu noma: Rīga · Yoyo$/);
});

test('a category link preview has the language’s image, its canonical address and a type', async ({
  page,
  request,
}) => {
  for (const [path, locale] of [
    ['/c/tools', 'en_US'],
    ['/lv/c/instrumenti', 'lv_LV'],
    ['/ru/c/instrumenty', 'ru_RU'],
  ] as const) {
    await page.goto(path);
    const og = (property: string) =>
      page.locator(`meta[property="og:${property}"]`).first().getAttribute('content');
    expect(await og('url'), path).toBe(`${SITE}${path}`);
    expect(await og('type'), path).toBe('website');
    expect(await og('locale'), path).toBe(locale);
    expect(await og('title'), path).toBe((await page.title()).replace(/ · Yoyo$/, ''));
    const image = (await og('image')) ?? '';
    expect(image, path).toMatch(new RegExp(`^${SITE}/`));
    const response = await request.get(image.replace(SITE, ''));
    expect(response.status(), image).toBe(200);
    expect(response.headers()['content-type']).toBe('image/png');
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  }
});

test('the catalog has a search title, its own description and hreflang in every language', async ({
  page,
}) => {
  for (const [prefix, title] of [
    ['', 'Rent things in the Baltics: every category · Yoyo'],
    ['/lv', 'Lietu noma Baltijā: visas kategorijas · Yoyo'],
  ] as const) {
    await page.goto(`${prefix}/c`);
    await expect(page).toHaveTitle(title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}${prefix}/c`);
    const hreflang = await page
      .locator('link[rel="alternate"][hreflang]')
      .evaluateAll((links) =>
        Object.fromEntries(links.map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')])),
      );
    expect(hreflang).toEqual({
      en: `${SITE}/c`,
      lv: `${SITE}/lv/c`,
      ru: `${SITE}/ru/c`,
      'x-default': `${SITE}/c`,
    });
  }
});

test('FAQPage data lives on /faq only', async ({ page }) => {
  const types = async (path: string) => {
    await page.goto(path);
    return page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) =>
        els.flatMap((e) => [JSON.parse(e.textContent ?? '{}')].flat().map((d) => d['@type'])),
      );
  };
  expect(await types('/faq')).toContain('FAQPage');
  expect(await types('/how-it-works')).not.toContain('FAQPage');
  expect(await types('/')).not.toContain('FAQPage');
});

test('a missing page answers 404 with its own title, noindex and one heading', async ({ page }) => {
  const base = (await import('../messages/lv.json', { with: { type: 'json' } })).default;
  for (const [path, title] of [
    ['/nope', 'This page rolled away · Yoyo'],
    ['/lv/nav-tadas-lapas', `${base.notFound.title} · Yoyo`],
  ] as const) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page).toHaveTitle(title);
    expect(await page.locator('meta[name="robots"]').first().getAttribute('content')).toMatch(/noindex/);
    await expect(page.locator('h1')).toHaveCount(1);
  }
});

/** What a crawler without JavaScript reads: the server's own HTML, scripts (the RSC payload) left out. */
async function serverHtml(response: { text(): Promise<string> }) {
  const html = (await response.text()).replace(/<script\b[\s\S]*?<\/script>/g, '');
  const all = (pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]!.trim());
  return {
    html,
    titles: all(/<title>([^<]*)<\/title>/g),
  };
}

test('a 404 can be left by its own link: "Back to home" shows the home page', async ({ page }) => {
  const base = (await import('../messages/en.json', { with: { type: 'json' } })).default;
  for (const path of ['/nope', '/u/nope']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: base.notFound.title }), path).toBeVisible();
    await page.getByRole('link', { name: base.notFound.back }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: base.market.hero.title }), path).toBeVisible();
    await expect(page.getByRole('heading', { name: base.notFound.title }), path).toHaveCount(0);
  }
});

test('page 2 of a category says so in its title; canonical is its own address, page 1 is unchanged', async ({
  request,
}) => {
  for (const [path, first, second] of [
    ['/c/tools', 'Tool rental in the Baltics', 'Tool rental in the Baltics, page 2'],
    ['/lv/c/instrumenti', 'Instrumentu noma Baltijā', 'Instrumentu noma Baltijā, 2. lapa'],
    [
      '/ru/c/instrumenty',
      'Аренда инструмента в странах Балтии',
      'Аренда инструмента в странах Балтии, страница 2',
    ],
  ] as const) {
    for (const [query, title] of [
      ['', first],
      ['?page=2', second],
    ] as const) {
      const page = await serverHtml(await request.get(`${path}${query}`));
      expect(page.titles).toEqual([`${title} · Yoyo`]);
      expect(page.html).toContain(`<link rel="canonical" href="${SITE}${path}${query}"/>`);
    }
  }
});

test('search has its own description, not the home page’s', async ({ page }) => {
  const base = (await import('../messages/en.json', { with: { type: 'json' } })).default;
  await page.goto('/search?q=drill');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    base.catalog.searchDescription,
  );
});
