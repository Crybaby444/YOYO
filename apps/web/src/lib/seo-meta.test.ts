import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import enBase from '../../messages/en.json';
import lvBase from '../../messages/lv.json';
import ruBase from '../../messages/ru.json';
import enSite from '../../messages/site/en.json';
import lvSite from '../../messages/site/lv.json';
import ruSite from '../../messages/site/ru.json';
// The real category tree (the API seeds it), so every category of every language is checked.
import { CATALOG, type CatalogCategory } from '../../../api/src/categories/catalog-data';
import {
  DESCRIPTION_MAX,
  TITLE_MAX,
  categoryMetaDescription,
  categoryMetaTitle,
  fitDescription,
  itemMetaDescription,
  profileMeta,
  type Translate,
} from './seo-meta';

const LANGUAGES = {
  en: { ...enBase, ...enSite },
  lv: { ...lvBase, ...lvSite },
  ru: { ...ruBase, ...ruSite },
} as const;
type Lang = keyof typeof LANGUAGES;

/** next-intl's own translator over one language, failing on any formatting error instead of hiding it. */
function intl(locale: Lang, namespace: string): Translate {
  const errors: string[] = [];
  const t = createTranslator({
    locale,
    messages: LANGUAGES[locale] as Record<string, unknown>,
    namespace: namespace as never,
    onError: (error) => errors.push(`${error.code}: ${error.message}`),
  }) as unknown as Translate;
  const checked = ((key: string, values?: Record<string, string | number>) => {
    const text = t(key, values);
    if (errors.length > 0) throw new Error(errors.join('\n'));
    return text;
  }) as Translate;
  checked.has = (key: string) => t.has(key);
  return checked;
}

const all = (nodes: CatalogCategory[]): CatalogCategory[] =>
  nodes.flatMap((node) => [node, ...all(node.children ?? [])]);

const ROOT_SLUGS = CATALOG.map((root) => root.slug);
const NO_PLACEHOLDER = /[{}]/;

describe('fitDescription', () => {
  it('joins whole sentences while they fit in 160 characters', () => {
    const a = 'A'.repeat(80) + '.';
    const b = 'B'.repeat(70) + '.';
    const c = 'C'.repeat(30) + '.';
    expect(fitDescription([a, b, c])).toBe(`${a} ${b}`);
    expect(fitDescription([a, null, '', c])).toBe(`${a} ${c}`);
  });

  it('fills a short description with as much of the next sentence as fits, cut at a word', () => {
    const lead = 'Latvijā nomai 10 lietas no cilvēkiem, sākot no 15 € dienā.';
    const next =
      'Urbjmašīnas, perforatori, slīpmašīnas, zāģi un tīrīšanas iekārtas darbiem, ko darāt reizi vai divas gadā.';
    const text = fitDescription([lead, next]);
    expect(text.startsWith(`${lead} Urbjmašīnas, perforatori`)).toBe(true);
    expect(text.endsWith('…')).toBe(true);
    expect(text.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(text.length).toBeGreaterThan(140);
  });

  it('cuts a first sentence that is too long at a word, with an ellipsis', () => {
    const long = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    const text = fitDescription([long]);
    expect(text.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(text.endsWith('…')).toBe(true);
    expect(long.startsWith(text.slice(0, -1))).toBe(true);
  });

  it('flattens white space', () => {
    expect(fitDescription(['  Two\n\nlines. '])).toBe('Two lines.');
  });
});

describe('category titles (owner 2026-12-18: the whole Baltics, the real city when filtered)', () => {
  for (const locale of Object.keys(LANGUAGES) as Lang[]) {
    const t = intl(locale, 'categoryIntro');

    it(`every root has its own hand-written title; it says the Baltics, never only Riga or Latvia (${locale})`, () => {
      const titles = new Set<string>();
      for (const slug of ROOT_SLUGS) {
        expect(t.has(`seoTitle.${slug}`), slug).toBe(true);
        const title = categoryMetaTitle(t, { root: slug, name: 'unused' });
        expect(title, slug).not.toMatch(NO_PLACEHOLDER);
        expect(title, slug).not.toMatch(/Rīg|Riga|Рига|Риге|Latvi|Латви/i);
        expect(title, slug).toMatch(/Baltics|Baltijā|Балтии/);
        expect(title).not.toContain('unused');
        titles.add(title);
      }
      expect(titles.size).toBe(ROOT_SLUGS.length);
    });

    it(`subcategories follow the pattern with their own name (${locale})`, () => {
      for (const root of CATALOG)
        for (const sub of all(root.children ?? [])) {
          const title = categoryMetaTitle(t, { root: null, name: sub.names[locale] });
          // The name, or its part before a colon when the whole one is too long for a tab title.
          expect(title).toContain(sub.names[locale].split(':')[0]!.trim());
          expect(title).not.toMatch(NO_PLACEHOLDER);
        }
    });

    it(`a page filtered to a city names that city instead (${locale})`, () => {
      const root = categoryMetaTitle(t, { root: 'tools', name: 'x', city: 'Kaunas' });
      const sub = categoryMetaTitle(t, { root: null, name: 'Drills', city: 'Tartu' });
      expect(root).toContain('Kaunas');
      expect(sub).toContain('Tartu');
      expect(`${root} ${sub}`).not.toMatch(/Baltics|Baltijā|Балтии/);
    });
  }

  it('every tab title, with “ · Yoyo”, fits in 65 characters: whole tree × 3 languages × the Baltics and long city names', () => {
    for (const locale of Object.keys(LANGUAGES) as Lang[]) {
      const t = intl(locale, 'categoryIntro');
      for (const node of all(CATALOG)) {
        const root = ROOT_SLUGS.includes(node.slug) ? node.slug : null;
        for (const city of [undefined, 'Druskininkai', 'Ķekavas novads', 'Kohtla-Järve']) {
          const title = categoryMetaTitle(t, { root, name: node.names[locale], city });
          expect(
            `${title} · Yoyo`.length,
            `${locale} ${node.slug} ${city ?? ''}: ${title}`,
          ).toBeLessThanOrEqual(TITLE_MAX + ' · Yoyo'.length);
          expect(title).not.toMatch(NO_PLACEHOLDER);
          // The place is kept whenever it fits: it is what people search for. It goes only when even the short
          // name with the place is too long (RU "Подметальная и коммунальная техника …").
          if (!city && !/Baltics|Baltijā|Балтии/.test(title)) {
            expect(root, `${locale} ${node.slug}`).toBeNull();
            const short = node.names[locale].split(':')[0]!.trim();
            const withPlace = t('seoPlace.baltics', { what: t('seoTitleSub', { name: short }) });
            expect(withPlace.length, `${locale} ${node.slug}`).toBeGreaterThan(TITLE_MAX);
          }
        }
      }
    }
  });

  it('a long subcategory name is shortened to the part before the colon, keeping the place', () => {
    expect(
      categoryMetaTitle(intl('en', 'categoryIntro'), {
        root: null,
        name: 'Team sports: football, basketball, volleyball, floorball',
      }),
    ).toBe('Team sports for rent in the Baltics');
  });

  it('page 2 and on says its number, page 1 does not (spot checks)', () => {
    const tools = { root: 'tools', name: 'x' };
    const en = intl('en', 'categoryIntro');
    expect(categoryMetaTitle(en, { ...tools, page: 1 })).toBe('Tool rental in the Baltics');
    expect(categoryMetaTitle(en, { ...tools, page: 2 })).toBe('Tool rental in the Baltics, page 2');
    expect(categoryMetaTitle(intl('lv', 'categoryIntro'), { ...tools, page: 2 })).toBe(
      'Instrumentu noma Baltijā, 2. lapa',
    );
    expect(categoryMetaTitle(intl('ru', 'categoryIntro'), { ...tools, page: 2 })).toBe(
      'Аренда инструмента в странах Балтии, страница 2',
    );
  });

  it('a later page keeps its number and still fits in 65 characters: whole tree × 3 languages', () => {
    for (const locale of Object.keys(LANGUAGES) as Lang[]) {
      const t = intl(locale, 'categoryIntro');
      for (const node of all(CATALOG)) {
        const root = ROOT_SLUGS.includes(node.slug) ? node.slug : null;
        for (const city of [undefined, 'Druskininkai', 'Ķekavas novads']) {
          const titles = [1, 2, 3, 120].map((page) =>
            categoryMetaTitle(t, { root, name: node.names[locale], city, page }),
          );
          expect(new Set(titles).size, titles.join(' | ')).toBe(titles.length);
          for (const [index, page] of [2, 3, 120].entries())
            expect(titles[index + 1], `${locale} ${node.slug}`).toMatch(new RegExp(`\\b${page}\\b`));
          for (const title of titles) {
            expect(`${title} · Yoyo`.length, title).toBeLessThanOrEqual(65);
            expect(title).not.toMatch(NO_PLACEHOLDER);
          }
        }
      }
    }
  });

  it('reads as written for search (spot checks)', () => {
    expect(categoryMetaTitle(intl('en', 'categoryIntro'), { root: 'tools', name: 'Tools' })).toBe(
      'Tool rental in the Baltics',
    );
    expect(categoryMetaTitle(intl('lv', 'categoryIntro'), { root: 'tools', name: 'Instrumenti' })).toBe(
      'Instrumentu noma Baltijā',
    );
    expect(categoryMetaTitle(intl('ru', 'categoryIntro'), { root: 'tools', name: 'Инструменты' })).toBe(
      'Аренда инструмента в странах Балтии',
    );
    expect(categoryMetaTitle(intl('en', 'categoryIntro'), { root: null, name: 'Drills' })).toBe(
      'Drills for rent in the Baltics',
    );
  });
});

describe('category descriptions', () => {
  const FACTS = { count: 128, price: '€1.50' };

  for (const locale of Object.keys(LANGUAGES) as Lang[]) {
    const tc = intl(locale, 'catalog');
    const ti = intl(locale, 'categoryIntro');

    it(`every category in every country and city fits in ${DESCRIPTION_MAX} characters (${locale})`, () => {
      for (const node of all(CATALOG)) {
        const root = ROOT_SLUGS.includes(node.slug) ? node.slug : null;
        for (const place of [
          { country: 'LV' },
          { country: 'LT' },
          { country: 'EE' },
          { country: 'LV', city: 'Ķekavas novads' },
        ] as const) {
          for (const facts of [FACTS, null]) {
            const text = categoryMetaDescription(tc, ti, {
              root,
              name: node.names[locale],
              facts,
              ...place,
            });
            expect(text.length, `${node.slug} ${JSON.stringify(place)}`).toBeLessThanOrEqual(DESCRIPTION_MAX);
            // Long enough to say something (a description of 58 characters wasted the result).
            expect(text.length, node.slug).toBeGreaterThan(facts ? 120 : 50);
            expect(text, node.slug).not.toMatch(NO_PLACEHOLDER);
          }
        }
      }
    });
  }

  it('leads with the count and the lowest price where the catalog is, then what the category is for', () => {
    const en = categoryMetaDescription(intl('en', 'catalog'), intl('en', 'categoryIntro'), {
      root: 'tools',
      name: 'Tools',
      facts: FACTS,
      country: 'LT',
    });
    expect(en).toBe(
      '128 items to rent from €1.50 a day, from people in Lithuania. ' +
        enSite.categoryIntro.roots.tools.split('. ')[0] +
        '.',
    );
    const lv = categoryMetaDescription(intl('lv', 'catalog'), intl('lv', 'categoryIntro'), {
      root: 'tools',
      name: 'Instrumenti',
      facts: { count: 3, price: '1,50 €' },
      country: 'EE',
    });
    expect(lv.startsWith('Igaunijā nomai 3 lietas no cilvēkiem, sākot no 1,50 € dienā.')).toBe(true);
    const ru = categoryMetaDescription(intl('ru', 'catalog'), intl('ru', 'categoryIntro'), {
      root: null,
      name: 'Дрели',
      facts: { count: 5, price: '2 €' },
      country: 'LV',
      city: 'Рига',
    });
    expect(ru.startsWith('Рига: 5 вещей напрокат у людей, от 2 € в день.')).toBe(true);
    expect(ru).toContain('Дрели');
  });

  it('an empty category still says what it is, without numbers', () => {
    const text = categoryMetaDescription(intl('en', 'catalog'), intl('en', 'categoryIntro'), {
      root: null,
      name: 'Drills',
      facts: null,
      country: 'LV',
    });
    expect(text).toMatch(/^Drills/);
    expect(text).not.toMatch(/\d/);
  });
});

describe('listing meta description (§4.5)', () => {
  const base = {
    title: 'Cordless drill',
    price: '€15',
    deposit: '€50',
    place: 'Rīga, Centrs',
    description: 'Two batteries and a case.',
  };

  it('says the price a day, the deposit and the place, then the owner’s words', () => {
    expect(itemMetaDescription(intl('en', 'item'), base)).toBe(
      'Cordless drill: €15 a day, deposit €50, in Rīga, Centrs. Two batteries and a case.',
    );
    expect(itemMetaDescription(intl('lv', 'item'), { ...base, price: '15 €', deposit: '50 €' })).toBe(
      'Cordless drill: 15 € dienā, drošības nauda 50 €. Vieta: Rīga, Centrs. Two batteries and a case.',
    );
    expect(itemMetaDescription(intl('ru', 'item'), { ...base, price: '15 €', deposit: '50 €' })).toBe(
      'Cordless drill: 15 € в день, залог 50 €. Место: Rīga, Centrs. Two batteries and a case.',
    );
  });

  it('without a deposit, a place or a description it still reads whole', () => {
    expect(
      itemMetaDescription(intl('en', 'item'), { ...base, deposit: null, place: '', description: null }),
    ).toBe('Cordless drill: €15 a day, no deposit.');
  });

  it('a long description is cut at a word so the whole stays within 160 characters', () => {
    for (const locale of Object.keys(LANGUAGES) as Lang[]) {
      const text = itemMetaDescription(intl(locale, 'item'), {
        ...base,
        title: 'Bosch GSR 18V-55 professional cordless drill with two batteries',
        description: 'Very good drill. '.repeat(30),
      });
      expect(text.length, locale).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(text.endsWith('…'), locale).toBe(true);
      expect(text, locale).not.toMatch(NO_PLACEHOLDER);
    }
  });
});

describe('profile meta (§4.6)', () => {
  const person = {
    firstName: 'Jānis',
    name: '@janis.o',
    username: 'janis.o',
    city: 'Rīga',
    titles: ['Cordless drill', 'Tent for four', 'Projector', 'Ladder'],
  };

  it('titles with the first name and the handle; describes what they lend, where, and the first three items', () => {
    expect(profileMeta(intl('en', 'profile'), person)).toEqual({
      title: 'Jānis (@janis.o): things for rent on Yoyo',
      description: 'Jānis lends 4 things in Rīga on Yoyo: Cordless drill, Tent for four, Projector.',
    });
  });

  it('without a city, a handle or a first name it drops just that part', () => {
    const meta = profileMeta(intl('en', 'profile'), {
      ...person,
      firstName: null,
      username: null,
      name: 'Anna',
      city: null,
      titles: ['Kayak'],
    });
    expect(meta).toEqual({
      title: 'Anna: things for rent on Yoyo',
      description: 'Anna lends 1 thing on Yoyo: Kayak.',
    });
    expect(profileMeta(intl('en', 'profile'), { ...person, titles: [] }).description).toBe(
      'Jānis lends nothing yet in Rīga on Yoyo.',
    );
  });

  it('one item reads as one, three as “among them” (LV/RU), never “among them” for a single thing', () => {
    const one = { ...person, titles: ['Drill'] };
    const three = { ...person, titles: ['Drill', 'Tent', 'Kayak'] };
    expect(profileMeta(intl('en', 'profile'), one).description).toBe(
      'Jānis lends 1 thing in Rīga on Yoyo: Drill.',
    );
    expect(profileMeta(intl('lv', 'profile'), one).description).toBe(
      'Jānis iznomā Yoyo 1 lietu (Rīga): Drill.',
    );
    expect(profileMeta(intl('ru', 'profile'), one).description).toBe(
      'Jānis сдаёт на Yoyo 1 вещь (Rīga): Drill.',
    );
    expect(profileMeta(intl('lv', 'profile'), three).description).toBe(
      'Jānis iznomā Yoyo 3 lietas (Rīga). Tostarp: Drill, Tent, Kayak.',
    );
    expect(profileMeta(intl('ru', 'profile'), three).description).toBe(
      'Jānis сдаёт на Yoyo 3 вещи (Rīga). Среди них: Drill, Tent, Kayak.',
    );
    expect(profileMeta(intl('en', 'profile'), three).description).toBe(
      'Jānis lends 3 things in Rīga on Yoyo: Drill, Tent, Kayak.',
    );
  });

  for (const locale of ['lv', 'ru'] as const)
    it(`reads whole in ${locale}, within 160 characters`, () => {
      const meta = profileMeta(intl(locale, 'profile'), {
        ...person,
        titles: ['A very long listing title about a camera kit'.repeat(2), 'B', 'C'],
      });
      expect(meta.title).toContain('Jānis (@janis.o)');
      expect(meta.description).toContain('Jānis');
      expect(meta.description).toContain('Rīga');
      expect(meta.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(`${meta.title} ${meta.description}`).not.toMatch(NO_PLACEHOLDER);
    });
});

describe('page titles and descriptions (§4.1–4.3, §4.7, owner Q1)', () => {
  const PAGES = ['home', 'howItWorks', 'faq', 'terms', 'privacy', 'cookies'] as const;

  for (const locale of Object.keys(LANGUAGES) as Lang[]) {
    const { pages, meta, catalog } = LANGUAGES[locale];

    it(`fit a search result and never narrow Yoyo to Riga or Latvia alone (${locale})`, () => {
      for (const key of PAGES) {
        expect(pages[key].description.length, key).toBeLessThanOrEqual(DESCRIPTION_MAX);
        expect(pages[key].title.length, key).toBeLessThanOrEqual(65);
      }
      for (const text of [meta.description, catalog.allDescription, catalog.searchDescription])
        expect(text.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      const generic = [
        pages.home.title,
        pages.home.description,
        catalog.allMetaTitle,
        catalog.allDescription,
      ];
      for (const text of generic) expect(text).not.toMatch(/Rīg|Riga|Рига|Риге/);
      // Where Latvia is named, Lithuania and Estonia are too.
      for (const text of [...generic, meta.description])
        if (/Latvi|Латви/.test(text))
          expect(text).toMatch(/(Lithuania|Lietuvā|Литв).*(Estonia|Igaunijā|Эстони)/);
    });
  }

  it('the cookies description is true: Google Analytics runs only with consent (S11)', () => {
    for (const locale of Object.keys(LANGUAGES) as Lang[]) {
      const text = LANGUAGES[locale].pages.cookies.description;
      expect(text).toContain('Google Analytics');
      expect(text).not.toMatch(/no tracking|izsekošan|слежк/i);
    }
  });
});
