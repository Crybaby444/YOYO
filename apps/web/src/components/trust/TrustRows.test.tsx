import { screen, within } from '@testing-library/react';
import { LOCALES, type Locale } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import { renderWithIntl } from '@/test/render';
import { HOME_TILES, TRUST_PROMISES, type TrustPromiseId } from './trust';
import { TrustRows } from './TrustRows';

type TrustMessages = (typeof en)['trust'];
const trust: Record<Locale, TrustMessages> = { en: en.trust, lv: lv.trust, ru: ru.trust };
const promise = (locale: Locale, id: TrustPromiseId) => trust[locale].promises[id];

/** A missing next-intl message renders as its key path: no rendered text may look like one. */
function expectNoMissingKeys(container: HTMLElement) {
  expect(container.textContent).not.toMatch(/\btrust\./);
}

describe('trust promises (one typed list)', () => {
  it('lists six promises, each with a title and a quiet line in every language', () => {
    expect(TRUST_PROMISES).toHaveLength(6);
    for (const locale of LOCALES)
      for (const id of TRUST_PROMISES) {
        expect(promise(locale, id).title.trim()).not.toBe('');
        expect(promise(locale, id).body.trim()).not.toBe('');
      }
  });

  it('has no texts for a promise that is not in the list', () => {
    for (const locale of LOCALES)
      expect(Object.keys(trust[locale].promises).sort()).toEqual([...TRUST_PROMISES].sort());
  });

  it('promises what moderation does today: a moderator checks every report, not every listing (owner, 2026-12-18)', () => {
    expect(TRUST_PROMISES).toContain('reports');
    expect(TRUST_PROMISES).not.toContain('reviewed' as TrustPromiseId);
    expect(promise('en', 'reports').body).toMatch(/moderator (checks|reviews) every report/);
    for (const locale of LOCALES) {
      const text = JSON.stringify(trust[locale].promises);
      expect(text, locale).not.toMatch(/before (it|they) goes? live|every listing|reviewed before/i);
    }
  });

  it('picks four of them for the home tiles', () => {
    expect(HOME_TILES).toHaveLength(4);
    for (const id of HOME_TILES) expect(TRUST_PROMISES).toContain(id);
  });
});

describe.each(LOCALES)('TrustRows in %s', (locale) => {
  it('rows: a named list, one item per promise with a decorative tick, a bold line and a quiet line', () => {
    const { container } = renderWithIntl(<TrustRows variant="rows" />, locale);
    const list = screen.getByRole('list', { name: trust[locale].label });
    expect(list.tagName).toBe('UL');
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(TRUST_PROMISES.length);
    items.forEach((item, index) => {
      const { title, body } = promise(locale, TRUST_PROMISES[index]!);
      expect(within(item).getByText(title)).toHaveClass('font-bold');
      expect(within(item).getByText(body)).toBeInTheDocument();
      const tick = item.querySelector('svg')!;
      expect(tick).toHaveAttribute('aria-hidden', 'true');
    });
    expectNoMissingKeys(container);
  });

  it('rows: shows only the promises asked for, in that order', () => {
    renderWithIntl(<TrustRows variant="rows" promises={['idChecked', 'deposit']} />, locale);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText(promise(locale, 'idChecked').title)).toBeInTheDocument();
    expect(within(items[1]!).getByText(promise(locale, 'deposit').title)).toBeInTheDocument();
  });

  it("rows: the owner's checked identity comes first when it is given, and only then", () => {
    const { container, unmount } = renderWithIntl(
      <TrustRows variant="rows" promises={['deposit']} ownerChecked="@andris" />,
      locale,
    );
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAttribute('data-promise', 'ownerChecked');
    expect(within(items[0]!).getByText(trust[locale].owner.title)).toHaveClass('font-bold');
    expect(items[0]!.textContent).toContain('@andris');
    expectNoMissingKeys(container);
    unmount();
    renderWithIntl(<TrustRows variant="rows" promises={['deposit']} />, locale);
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(trust[locale].owner.title)).toBeNull();
  });

  it('tiles: a named list of the four home promises', () => {
    const { container } = renderWithIntl(<TrustRows variant="tiles" />, locale);
    const list = screen.getByRole('list', { name: trust[locale].label });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    items.forEach((item, index) => {
      const { title, body } = promise(locale, HOME_TILES[index]!);
      expect(within(item).getByText(title)).toBeInTheDocument();
      expect(within(item).getByText(body)).toBeInTheDocument();
      expect(item.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    });
    expectNoMissingKeys(container);
  });

  it('line: one quiet line, not a list, with a link to how it works', () => {
    const { container } = renderWithIntl(<TrustRows variant="line" />, locale);
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText(trust[locale].line.text)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: trust[locale].line.link });
    expect(link).toHaveAttribute('href', locale === 'en' ? '/how-it-works' : `/${locale}/how-it-works`);
    expectNoMissingKeys(container);
  });

  it('line: the link can point elsewhere', () => {
    renderWithIntl(<TrustRows variant="line" href="/faq" />, locale);
    expect(screen.getByRole('link', { name: trust[locale].line.link })).toHaveAttribute(
      'href',
      locale === 'en' ? '/faq' : `/${locale}/faq`,
    );
  });
});

describe('TrustRows styling', () => {
  it('is flat: hairlines between rows, no shadows, no filled panels', () => {
    for (const variant of ['rows', 'tiles', 'line'] as const) {
      const { container, unmount } = renderWithIntl(<TrustRows variant={variant} />);
      expect(container.innerHTML).not.toMatch(/shadow|gradient|bg-(?!transparent)/);
      unmount();
    }
    const { container } = renderWithIntl(<TrustRows variant="rows" />);
    expect(container.querySelector('ul')).toHaveClass('divide-y');
  });
});
