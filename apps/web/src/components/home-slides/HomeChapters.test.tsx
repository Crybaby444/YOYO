import { screen, within } from '@testing-library/react';
import type { Locale, PublicReview } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import siteEn from '../../../messages/site/en.json';
import siteLv from '../../../messages/site/lv.json';
import siteRu from '../../../messages/site/ru.json';
import { LEND_STEPS, RENT_STEPS } from '@/lib/deal-steps';
import { SERVICE_FACTS } from '@/lib/site';
import { renderWithIntl } from '@/test/render';
import { HowSlide } from './HowSlide';
import { ReviewsSlide } from './ReviewsSlide';

const MESSAGES = { en, lv, ru } as const;
const SITE = { en: siteEn, lv: siteLv, ru: siteRu } as const;
const LOCALES = ['en', 'lv', 'ru'] as const satisfies readonly Locale[];
const prefix = (locale: Locale) => (locale === 'en' ? '' : `/${locale}`);
const slide = (id: string) => document.querySelector(`[data-home-slide="${id}"]`) as HTMLElement;

/** A chapter of the home: the page's rhythm, a hairline above, no second shade, no shadow, no gradient. */
function expectChapter(id: string) {
  const section = slide(id);
  expect(section).toHaveClass('border-t');
  expect(section.className).not.toMatch(/min-h-|bg-|shadow/);
  expect(section.querySelector('.page')).toHaveClass('page-chapter');
  expect(section.innerHTML).not.toMatch(/shadow-|gradient|(?<![\w:/-])bg-(?!canvas|cta|surface)/);
  // No ICU placeholder left unfilled.
  expect(section.textContent).not.toMatch(/[{}]/);
}

describe('How a deal goes (home block 5)', () => {
  for (const locale of LOCALES)
    it(`in ${locale}: Renting | Lending, four numbered steps each with a line of substance, and the way to each part of How it works`, () => {
      const m = MESSAGES[locale];
      const site = SITE[locale];
      renderWithIntl(<HowSlide />, locale);
      expect(screen.getByRole('heading', { level: 2, name: m.market.steps.title })).toBeInTheDocument();

      const rent = screen.getByRole('list', { name: site.howItWorksPage.rent.tab });
      const rentSteps = within(rent).getAllByRole('listitem');
      expect(rentSteps).toHaveLength(4);
      RENT_STEPS.forEach((id, at) => {
        expect(rentSteps[at]).toHaveTextContent(String(at + 1));
        expect(rentSteps[at]).toHaveTextContent(m.market.steps.rent[id].title);
      });
      // The deadlines are the settings' (never typed).
      expect(rentSteps[0]).toHaveTextContent(String(SERVICE_FACTS.requestHours));
      expect(rentSteps[1]).toHaveTextContent(String(SERVICE_FACTS.paymentHours));

      const lend = screen.getByRole('list', { name: site.howItWorksPage.lend.tab });
      const lendSteps = within(lend).getAllByRole('listitem');
      expect(lendSteps).toHaveLength(4);
      LEND_STEPS.forEach((id, at) => {
        expect(lendSteps[at]).toHaveTextContent(String(at + 1));
        expect(lendSteps[at]).toHaveTextContent(m.market.steps.lend[id].title);
      });
      expect(lendSteps[3]).toHaveTextContent(String(SERVICE_FACTS.checkHours));

      expect(screen.getByRole('link', { name: m.market.steps.rentLink })).toHaveAttribute(
        'href',
        `${prefix(locale)}/how-it-works#rent`,
      );
      expect(screen.getByRole('link', { name: m.market.lend.how })).toHaveAttribute(
        'href',
        `${prefix(locale)}/how-it-works#lend`,
      );
      expectChapter('how');
    });

  it('takes its steps from today’s flow (`market.steps`), the same keys How it works reads', () => {
    expect(RENT_STEPS).toEqual(['request', 'pay', 'handover', 'return']);
    expect(LEND_STEPS).toEqual(['list', 'answer', 'handover', 'return']);
  });
});

describe('What people say (home block 9)', () => {
  const review = (id: string): PublicReview => ({
    id,
    rating: 5,
    itemRating: 4,
    text: `Words of review ${id}.`,
    createdAt: '2026-12-10T10:00:00.000Z',
    author: { id: `a${id}`, name: `Anna ${id}` },
    authorRole: 'RENTER',
    listing: { id: `l${id}`, title: `Tent ${id}` },
  });

  it('shows the real reviews it is given: the public name, the stars, the words and the item', () => {
    renderWithIntl(<ReviewsSlide reviews={[review('1'), review('2'), review('3')]} />);
    expect(screen.getByRole('heading', { level: 2, name: en.market.reviews.title })).toBeInTheDocument();
    const block = slide('reviews');
    expect(within(block).getAllByRole('listitem')).toHaveLength(3);
    expect(block).toHaveTextContent('Anna 1');
    expect(block).toHaveTextContent('Words of review 2.');
    expect(within(block).getAllByRole('img', { name: /5/ })).toHaveLength(3);
    expect(within(block).getByRole('link', { name: 'Tent 3' }).getAttribute('href')).toMatch(
      /\/listings\/l3/,
    );
    expectChapter('reviews');
  });

  it('is hidden with fewer than three reviews', () => {
    renderWithIntl(<ReviewsSlide reviews={[review('1'), review('2')]} />);
    expect(slide('reviews')).toBeNull();
  });
});

describe('No closing call (T-119, owner 2026-12-18: the block is cut)', () => {
  for (const locale of LOCALES)
    it(`in ${locale}: no "Need it for a day?" block and none of its texts left`, () => {
      expect(MESSAGES[locale].market).not.toHaveProperty('closing');
    });
});
