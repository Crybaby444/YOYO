import { waitFor } from '@testing-library/react';
import type { PublicReview } from '@yoyo/shared';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { LendCalculator } from '@/components/market/LendCalculator';
import { HOME_QUESTIONS } from '@/lib/faq';
import { PUBLIC_FEES } from '@/lib/fees';
import { rememberViewed } from '@/lib/catalog/recently-viewed';
import { homeCategories } from '@/lib/home/categories';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute } from '@/test/fake-api';
import { testCategories } from '@/test/listings';
import { renderWithIntl, renderWithSession } from '@/test/render';
import { CategoriesSlide } from './CategoriesSlide';
import { FeeSlide } from './FeeSlide';
import { HowSlide } from './HowSlide';
import { NearSlide } from './NearSlide';
import { QuestionsSlide } from './QuestionsSlide';
import { RecentSlide } from './RecentSlide';
import { ReviewsSlide } from './ReviewsSlide';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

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

/** Every block after the first screen, in the order of the page (no closing call), with real-shaped data. */
const BLOCKS: readonly [string, () => ReactElement][] = [
  [
    'near',
    () => (
      <NearSlide items={['Tent', 'Drill', 'Kayak'].map((title, i) => catalogItem({ id: `n${i}`, title }))} />
    ),
  ],
  ['recent', () => <RecentSlide />],
  [
    'categories',
    () => <CategoriesSlide tiles={homeCategories(testCategories, { counts: {} })} locale="en" />,
  ],
  ['how', () => <HowSlide />],
  ['earn', () => <LendCalculator />],
  ['fee', () => <FeeSlide fees={PUBLIC_FEES} />],
  ['reviews', () => <ReviewsSlide reviews={[review('1'), review('2'), review('3')]} />],
  [
    'questions',
    () => (
      <QuestionsSlide
        items={HOME_QUESTIONS.map((id) => ({ id, question: `Question ${id}`, answer: `Answer ${id}` }))}
        title="Questions"
        all="All questions"
      />
    ),
  ],
];

const CENTRING =
  /(^|\s)(text-center|items-center|justify-center|mx-auto|self-center|place-items-center)(\s|$)/;

describe('The home’s blocks are composed on a 12-column grid, not a centred column (T-115)', () => {
  for (const [id, block] of BLOCKS)
    it(`${id}: on the grid, its heading at the left, every part placed on the columns`, async () => {
      if (id === 'recent') {
        // The row is there only once this browser opened something.
        rememberViewed(catalogItem({ id: 'seen', title: 'Tent' }));
        renderWithSession(block(), { client: fakeApi(meRoute(null)).client, hasSession: false });
      } else renderWithIntl(block());
      await waitFor(() => expect(document.querySelector(`[data-home-slide="${id}"]`)).not.toBeNull());
      const section = document.querySelector(`[data-home-slide="${id}"]`) as HTMLElement;
      expect(section).not.toBeNull();
      expect(section).toHaveClass('border-t');
      const grid = section.querySelector('.page') as HTMLElement;
      expect(grid).toHaveClass('page-chapter', 'home-grid');
      expect(grid.className).not.toMatch(CENTRING);

      // Every part of the block sits on the columns: a span of the 12 (or the full row).
      const parts = [...grid.children].filter((el) => !el.classList.contains('sr-only'));
      expect(parts.length).toBeGreaterThan(0);
      for (const part of parts)
        expect(part.className, `${id}: ${part.outerHTML.slice(0, 120)}`).toMatch(/col-/);

      // The heading reads from the left: nothing between it and the grid centres it.
      const heading = section.querySelector('h2') as HTMLElement;
      for (let el: HTMLElement | null = heading; el && el !== grid; el = el.parentElement)
        expect(el.className, `${id}: ${el.tagName}`).not.toMatch(CENTRING);
    });
});
