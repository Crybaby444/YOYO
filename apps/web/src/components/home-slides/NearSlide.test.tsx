import { fireEvent, screen, within } from '@testing-library/react';
import type { Locale } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import { NEAR_ROWS } from '@/lib/home/near';
import { catalogItem } from '@/test/catalog';
import { renderWithIntl } from '@/test/render';
import { NearSlide } from './NearSlide';

const MESSAGES = { en, lv, ru } as const;
const slide = () => document.querySelector('[data-home-slide="near"]') as HTMLElement;

const items = [
  catalogItem({ id: 'a', title: 'Event tent 3 × 6', dailyCents: 3500, district: 'Ķengarags', city: 'Rīga' }),
  catalogItem({ id: 'b', title: 'Stroller', dailyCents: 600, district: 'Mežciems' }),
  catalogItem({ id: 'c', title: 'Ladder, 3 m', dailyCents: 500, district: null, city: 'Jūrmala' }),
  catalogItem({ id: 'd', title: 'Party speaker' }),
  catalogItem({ id: 'e', title: 'Sup board' }),
  catalogItem({ id: 'f', title: 'Pressure washer' }),
  catalogItem({ id: 'g', title: 'Road bike' }),
];

describe('Near you (the home’s first block after the hero: real things, not slogans)', () => {
  for (const locale of ['en', 'lv', 'ru'] as const satisfies readonly Locale[])
    it(`in ${locale}: a short plain label, no count heading, no city pills, no "nearby" promise`, () => {
      const m = MESSAGES[locale];
      renderWithIntl(<NearSlide items={items} />, locale);
      const heading = screen.getByRole('heading', { level: 2 });
      expect(heading.id).toBe('home-near');
      expect(heading).toHaveTextContent(m.market.near.title);
      expect(m.market.near.title).not.toContain('{count');
      expect(m.market.near).not.toHaveProperty('cities');
      expect(slide().querySelector('a[href*="city="]')).toBeNull();
      expect(slide().textContent).not.toMatch(/nearby|near you|tuvumā|tepat|рядом/i);
    });

  it('shows the newest thing big, with its price a day and its place as a sentence, linking to its page', () => {
    renderWithIntl(<NearSlide items={items} />, 'en');
    const feature = slide().querySelector('[data-near-feature]') as HTMLElement;
    expect(feature).toHaveTextContent('Event tent 3 × 6');
    expect(feature).toHaveTextContent('€35 a day in Ķengarags, Rīga');
    expect(within(feature).getByRole('link', { name: /Event tent/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/listings\/a-/),
    );
    expect(feature.querySelector('img')).toHaveAttribute('src', expect.any(String));
  });

  it('lists the next ones as rows (title, price a day, place), a few only, each to its page', () => {
    renderWithIntl(<NearSlide items={items} />, 'en');
    const rows = slide().querySelectorAll('[data-near-row]');
    expect(rows).toHaveLength(NEAR_ROWS);
    expect(rows[0]).toHaveTextContent('Stroller');
    expect(rows[0]).toHaveTextContent('€6');
    expect(rows[0]).toHaveTextContent('Mežciems');
    expect(rows[1]).toHaveTextContent('Jūrmala'); // no district: the city
    expect(within(rows[0] as HTMLElement).getByRole('link')).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/listings\/b-/),
    );
  });

  it('leads to everything new', () => {
    renderWithIntl(<NearSlide items={items} />, 'en');
    expect(within(slide()).getByRole('link', { name: en.market.near.all })).toHaveAttribute(
      'href',
      '/search?sort=new',
    );
  });

  it('with one thing, no rows; with nothing, no block', () => {
    const { unmount } = renderWithIntl(<NearSlide items={items.slice(0, 1)} />, 'en');
    expect(slide().querySelectorAll('[data-near-row]')).toHaveLength(0);
    unmount();
    renderWithIntl(<NearSlide items={[]} />, 'en');
    expect(slide()).toBeNull();
  });

  it('a cover that cannot be loaded becomes the quiet “No photo”, never a broken picture', () => {
    renderWithIntl(<NearSlide items={items} />, 'en');
    const feature = slide().querySelector('[data-near-feature]') as HTMLElement;
    fireEvent.error(feature.querySelector('img')!);
    expect(feature.querySelector('img')).toBeNull();
    expect(feature.querySelector('[data-no-photo]')).toHaveTextContent(en.catalog.card.noPhoto);
  });

  it('is a chapter of the home: a hairline above, flat, on the one ground', () => {
    renderWithIntl(<NearSlide items={items} />, 'en');
    expect(slide()).toHaveClass('border-t');
    expect(slide().innerHTML).not.toMatch(/shadow-|gradient|bg-mist/);
  });
});
