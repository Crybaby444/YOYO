import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCALES } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';

/**
 * The catalog, the listing and the booking box say each fact once: one cancellation key set for
 * the listing and the builder, one privacy line, one trust block, deadlines from code.
 */
const WEB = join(__dirname, '../..');
type Tree = { [key: string]: string | Tree };
const read = (file: string) => JSON.parse(readFileSync(join(WEB, 'messages', file), 'utf8')) as Tree;
const at = (tree: Tree, path: string) =>
  path.split('.').reduce<string | Tree | undefined>((node, key) => (node as Tree | undefined)?.[key], tree);

describe.each(LOCALES)('one place per fact in %s', (locale) => {
  const base = read(`${locale}.json`);
  const deals = read(`deals/${locale}.json`);

  it('has one cancellation key set', () => {
    expect(Object.keys(at(base, 'cancellation') as Tree)).toEqual(
      expect.arrayContaining(['title', 'names', 'FLEXIBLE', 'MODERATE', 'STRICT', 'segments', 'note']),
    );
    expect(at(base, 'item.cancellation')).toBeUndefined();
    expect(at(base, 'builder.rules.cancellation')).toBeUndefined();
  });

  it('has one renter privacy line and no "Always with Yoyo" list', () => {
    expect(at(base, 'item.facts.placeNote')).toEqual(expect.any(String));
    expect(at(base, 'listingWhere')).toBeUndefined();
    expect(at(base, 'trust.always')).toBeUndefined();
  });

  it('has no line that only describes the calendar or the booking box', () => {
    expect(at(base, 'item.price.pick')).toBeUndefined();
    expect(at(base, 'catalog.filters.datesHint')).toBeUndefined();
  });

  it('takes the answer deadline from code and never calls the deposit frozen', () => {
    for (const path of ['booking.offer.note', 'booking.sent']) {
      expect(at(deals, path), path).toContain('{requestHours');
      expect(at(deals, path), path).not.toMatch(/\d/);
    }
    expect(JSON.stringify(at(deals, 'booking'))).not.toMatch(/frozen|iesald|замор/i);
  });
});

describe('the listing page', () => {
  const page = readFileSync(join(WEB, 'src/app/[locale]/listings/[id]/page.tsx'), 'utf8');

  it('has one trust block, the rows under the title', () => {
    expect(page.match(/<TrustRows\b/g)).toHaveLength(1);
    expect(page).toContain('<TrustRows variant="rows"');
  });

  it('tells "How to rent" with the shared renting steps', () => {
    expect(page).toContain("dealSteps(tMarket, 'rent')");
  });
});
