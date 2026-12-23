import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { parseCatalogParams } from '@/lib/catalog/params';
import { renderWithIntl } from '@/test/render';
import { EmptyResults, looseningHint } from './EmptyResults';

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: 'catalog.empty') =>
    Promise.resolve(createTranslator({ locale: 'en', messages: en, namespace })),
}));

const t = (key: string) => (en.catalog.empty as Record<string, string>)[key]!;
const hint = (query: string) => looseningHint(parseCatalogParams(new URLSearchParams(query)), t);

describe('looseningHint (what to loosen when nothing was found)', () => {
  it('says it as one sentence: the lead, then each thing to loosen', () => {
    expect(hint('q=drill')).toBe('Try: use a shorter or more general word');
    expect(hint('q=drill&price_max=5&city=riga')).toBe(
      'Try: widen the price range, pick another city or any city, use a shorter or more general word',
    );
  });

  it('says nothing when there is nothing to loosen (no dangling colon)', () => {
    expect(hint('')).toBeNull();
  });
});

describe('EmptyResults (the ways out)', () => {
  const show = async (query: string) =>
    renderWithIntl(
      await EmptyResults({ params: parseCatalogParams(new URLSearchParams(query)), resetHref: '/c/tents' }),
    );
  const links = () => screen.getAllByRole('link').map((link) => link.textContent);

  it('offers to reset only what is set: in an empty category the button would lead to the same page', async () => {
    await show('');
    expect(links()).toEqual(['All categories']);
  });

  it('a word alone is no filter either', async () => {
    await show('q=zzz');
    expect(links()).toEqual(['All categories']);
  });

  it.each(['price_max=5', 'from=2027-01-02&to=2027-01-04', 'city=riga', 'district=teika', 'page=9'])(
    'resets %s',
    async (query) => {
      await show(query);
      expect(links()).toEqual(['Reset the filters', 'All categories']);
      expect(screen.getByRole('link', { name: 'Reset the filters' })).toHaveAttribute('href', '/c/tents');
    },
  );
});
