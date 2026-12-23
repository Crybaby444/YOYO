import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import siteEn from '../../../messages/site/en.json';
import { HOME_QUESTIONS } from '@/lib/faq';
import { homeCategories } from '@/lib/home/categories';
import { testCategories } from '@/test/listings';
import { renderWithIntl } from '@/test/render';
import { CategoriesSlide } from './CategoriesSlide';
import { QuestionsSlide } from './QuestionsSlide';

const slide = (id: string) => document.querySelector(`[data-home-slide="${id}"]`) as HTMLElement;

/** A chapter of the home: the page's rhythm, a hairline above, no second shade, no shadow. */
function expectChapter(id: string) {
  const section = slide(id);
  expect(section).toHaveClass('border-t');
  expect(section.className).not.toMatch(/min-h-|bg-|shadow/);
  expect(section.querySelector('.page')).toHaveClass('page-chapter');
  expect(section.innerHTML).not.toMatch(/shadow-|gradient/);
}

describe('What people rent (home block 4)', () => {
  const root = testCategories[0]!;
  const roots = [
    root,
    { ...root, id: 'r2', slugs: { en: 'tools', lv: 'instrumenti', ru: 'instrumenty' }, children: [] },
  ];

  it('eight tiles at most, each a link to its category page in the language, with its count', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...root,
      id: `r${i}`,
      slugs: { en: `c${i}`, lv: `c${i}-lv`, ru: `c${i}-ru` },
      children: [],
    }));
    renderWithIntl(<CategoriesSlide tiles={homeCategories(many, { counts: {} })} locale="lv" />, 'lv');
    expect(screen.getByRole('heading', { level: 2, name: lv.market.categories.title })).toBeInTheDocument();
    const links = within(slide('categories')).getAllByRole('link');
    expect(links).toHaveLength(8);
    expect(links[0]).toHaveAttribute('href', '/lv/c/c0-lv');
    expect(links[0]).toHaveTextContent(lv.catalog.inCategory.match(/=0 \{([^}]*)\}/)![1]!);
    expectChapter('categories');
  });

  it('covers a tile with the newest listing’s photo, else the card’s own “No photo” sheet', () => {
    const tiles = homeCategories(roots, {
      counts: { 'cat-consoles': 3 },
      covers: { [root.id]: [{ thumb: 't.jpg', card: 'card.jpg' }] },
    });
    renderWithIntl(<CategoriesSlide tiles={tiles} locale="en" />);
    const [full, empty] = within(slide('categories')).getAllByRole('link');
    expect(full!.querySelector('img')).toHaveAttribute('src', 'card.jpg');
    expect(full).toHaveAttribute('href', `/c/${root.slugs.en}`);
    expect(full).toHaveTextContent('3 items');
    expect(empty!.querySelector('img')).toBeNull();
    expect(empty!.querySelector('[data-no-photo]')).toHaveTextContent(en.market.categories.noPhoto);
    expect(empty).toHaveAttribute('href', '/c/tools');
  });

  it('is left out when there are no categories', () => {
    renderWithIntl(<CategoriesSlide tiles={[]} locale="en" />);
    expect(slide('categories')).toBeNull();
  });
});

describe('Questions (home block 11)', () => {
  const items = HOME_QUESTIONS.map((id) => ({
    id,
    question: siteEn.faq.questions[id].q,
    answer: siteEn.faq.questions[id].a,
  }));

  it('six questions from the FAQ and the way to all of them', () => {
    renderWithIntl(<QuestionsSlide items={items} title="Questions" all="All questions" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Questions' })).toBeInTheDocument();
    const questions = slide('questions').querySelectorAll('details');
    expect(questions).toHaveLength(6);
    expect(questions[0]).toHaveTextContent(siteEn.faq.questions[HOME_QUESTIONS[0]].q);
    expect(screen.getByRole('link', { name: 'All questions' })).toHaveAttribute('href', '/faq');
    expectChapter('questions');
  });
});
