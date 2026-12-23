/**
 * The words search engines read for the catalog, item and profile pages: titles that
 * match what people search for, and descriptions that fit in a result (≤ 160 characters, cut at a
 * sentence). Pure functions over next-intl's `t`, so tests run them on the real messages of every
 * language. Geography (owner, 2026-12-18): Yoyo serves the whole Baltics, so a page that is not filtered
 * to a city says "the Baltics" and never only Riga or Latvia; a page filtered to a city names it.
 */

/** next-intl's translator for one namespace (getTranslations / createTranslator). */
export type Translate = {
  (key: string, values?: Record<string, string | number>): string;
  has(key: string): boolean;
};

/** A category's title before “ · Yoyo”, so the whole tab title stays within 65 characters. */
export const TITLE_MAX = 65 - ' · Yoyo'.length;

/** About what a search result shows before it cuts the text. */
export const DESCRIPTION_MAX = 160;

const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The sentences of a text (a full stop, "!" or "?" followed by a space). */
export function sentences(text: string): string[] {
  return flat(text)
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);
}

/** `text` cut at a word to `max` characters, with an ellipsis when cut. */
export function cutAtWord(text: string, max: number): string {
  const clean = flat(text);
  if (clean.length <= max) return clean;
  return `${clean
    .slice(0, max - 1)
    .replace(/\s+\S*$/, '')
    .replace(/[\s,.;:—–-]+$/, '')}…`;
}

/** Below this, a description that has room left takes part of the next sentence rather than stop short. */
const FILL_BELOW = 120;

/**
 * Whole sentences joined while they fit in `max`; a first sentence that is too long on its own is cut
 * at a word. When the next sentence does not fit and the text is still short, as much of it as fits is
 * added, cut at a word. Empty parts are skipped.
 */
export function fitDescription(parts: (string | null | undefined)[], max = DESCRIPTION_MAX): string {
  let text = '';
  for (const part of parts) {
    const clean = part ? flat(part) : '';
    if (!clean) continue;
    if (!text) {
      text = cutAtWord(clean, max);
      if (text.endsWith('…')) return text;
      continue;
    }
    if (text.length + 1 + clean.length <= max) {
      text = `${text} ${clean}`;
      continue;
    }
    if (text.length < FILL_BELOW) text = `${text} ${cutAtWord(clean, max - text.length - 1)}`;
    break;
  }
  return text;
}

/**
 * A category's search title (`categoryIntro`): a root has its own phrase written for search in each
 * language ("Instrumentu noma", "Аренда инструмента"), a subcategory its name in a pattern; then the
 * Baltics, or the city the page is filtered to. Page 2 and on ends with its number (each is indexed on its
 * own address, so two pages must not share a title); the words before it give way, the number never does.
 */
export function categoryMetaTitle(
  t: Translate,
  { root, name, city, page = 1 }: { root: string | null; name: string; city?: string; page?: number },
): string {
  const numbered = (title: string) => (page > 1 ? t('seoPage', { title, page }) : title);
  const max = TITLE_MAX - numbered('').length;
  /** The first wording that fits with the page's number, else the last resort cut at a word. */
  const fit = (wordings: string[], last: string) =>
    numbered(wordings.find((title) => title.length <= max) ?? cutAtWord(last, max));
  const place = (what: string) =>
    city ? t('seoPlace.city', { what, city }) : t('seoPlace.baltics', { what });
  if (root && t.has(`seoTitle.${root}`)) {
    const what = t(`seoTitle.${root}`);
    return fit([place(what), what], what);
  }
  // A long subcategory name ("Team sports: football, basketball, …") gives way to its part before the colon,
  // and only then is the place dropped: the tab and the search result cut a title at about 65 characters.
  const short = name.split(':')[0]!.trim();
  const full = t('seoTitleSub', { name });
  const brief = t('seoTitleSub', { name: short });
  return fit([place(full), place(brief), brief], brief);
}

/**
 * A category's meta description: how many items, from what price and where (the country the catalog
 * shows, or the page's city), then what the category is for (a root's intro, a subcategory's line), as
 * many whole sentences as fit. `facts` is null for an empty category.
 */
export function categoryMetaDescription(
  catalog: Translate,
  intro: Translate,
  {
    root,
    name,
    facts,
    country,
    city,
  }: {
    root: string | null;
    name: string;
    facts: { count: number; price: string } | null;
    country: string;
    city?: string;
  },
): string {
  const lead = facts
    ? city
      ? catalog('categoryDescriptionCity', { ...facts, city })
      : catalog('categoryDescription', { ...facts, country })
    : null;
  const about =
    root && intro.has(`roots.${root}`)
      ? sentences(intro(`roots.${root}`))
      : [catalog('categorySubDescription', { name })];
  return fitDescription([lead, ...about]);
}

/**
 * An item's meta description (§4.5): the price a day, the deposit and the place, then as much of the
 * owner's own words as fits.
 */
export function itemMetaDescription(
  t: Translate,
  {
    title,
    price,
    deposit,
    place,
    description,
  }: { title: string; price: string; deposit: string | null; place: string; description: string | null },
): string {
  const depositText = deposit ? t('metaDeposit', { amount: deposit }) : t('metaNoDeposit');
  const lead = place
    ? t('metaDescription', { title, price, deposit: depositText, place })
    : t('metaDescriptionNoPlace', { title, price, deposit: depositText });
  const facts = cutAtWord(lead, DESCRIPTION_MAX);
  const room = DESCRIPTION_MAX - facts.length - 1;
  if (!description || facts.endsWith('…') || room < 20) return facts;
  return `${facts} ${cutAtWord(description, room)}`;
}

/**
 * A public profile's title and description (§4.6): the first name and the handle; how many things they
 * lend, where, and the first three. A part that is not known is left out.
 */
export function profileMeta(
  t: Translate,
  {
    firstName,
    name,
    username,
    city,
    titles,
  }: {
    firstName: string | null;
    name: string;
    username: string | null;
    city: string | null;
    titles: string[];
  },
): { title: string; description: string } {
  const who = firstName ?? name;
  const title =
    username && who !== `@${username}`
      ? t('metaTitle', { name: who, username })
      : t('metaTitleNoHandle', { name: who });
  const count = titles.length;
  const lead = city
    ? t('descriptionCity', { name: who, count, city })
    : t('description', { name: who, count });
  if (count === 0) return { title, description: cutAtWord(lead, DESCRIPTION_MAX) };
  const items = titles.slice(0, 3).join(', ');
  const full = t('descriptionItems', { lead: lead.replace(/\.$/, ''), items, count });
  return { title, description: full.length <= DESCRIPTION_MAX ? full : cutAtWord(full, DESCRIPTION_MAX) };
}
