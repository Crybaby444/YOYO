import type { PublicReview, ReviewPage } from '@yoyo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileTabs } from '@/components/profile/ProfileTabs';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { RatingCard } from './RatingCard';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/u/owner-1',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const review = (over: Partial<PublicReview> = {}): PublicReview => ({
  id: 'rv1',
  rating: 5,
  itemRating: 5,
  text: 'Easy hand-over, exactly as shown.',
  createdAt: '2026-12-05T10:00:00.000Z',
  author: { id: 'u2', name: '@rita' },
  authorRole: 'RENTER',
  listing: { id: 'cm1', title: 'Cordless drill' },
  ...over,
});
const page = (over: Partial<ReviewPage> = {}): ReviewPage => ({
  items: [review(), review({ id: 'rv2', text: 'An older one, about the saw.' })],
  total: 12,
  page: 1,
  pageSize: 10,
  average: 4.8,
  breakdown: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 10 },
  ...over,
});
const user = (over: Partial<Parameters<typeof RatingCard>[0]['user']> = {}) => ({
  id: 'owner-1',
  rating: 4.8,
  reviewCount: 12,
  completedDeals: 9,
  ...over,
});
const renderCard = (ui: ReactElement, locale: 'en' | 'lv' | 'ru' = 'en') =>
  renderWithSession(ui, { client: fakeApi(meRoute(null)).client, hasSession: false, locale });
const card = () => document.querySelector<HTMLElement>('[data-rating-card]')!;
const bars = () =>
  Object.fromEntries(
    [...document.querySelectorAll<HTMLElement>('[data-bar]')].map((b) => [b.dataset.bar, b.style.width]),
  );

describe('RatingCard', () => {
  it('is not there without reviews', () => {
    renderCard(<RatingCard user={user({ rating: null, reviewCount: 0 })} reviews={null} />);
    expect(card()).toBeNull();
  });

  it('reads "Rated 4.8 out of 5, 12 reviews" and shows the score, the deals and the newest review', () => {
    renderCard(<RatingCard user={user()} reviews={page()} />);
    expect(screen.getByRole('button')).toHaveAccessibleName('Rated 4.8 out of 5, 12 reviews');
    expect(card()).toHaveTextContent('9 deals');
    expect(screen.getByRole('figure')).toHaveTextContent(
      '“Easy hand-over, exactly as shown.”@rita · Cordless drill',
    );
    expect(card()).not.toHaveTextContent('An older one');
  });

  it.each([
    ['en', 1, 'Rated 5.0 out of 5, 1 review', '1 deal'],
    ['lv', 1, 'Vērtējums 5,0 no 5, 1 atsauksme', '1 darījums'],
    ['lv', 3, 'Vērtējums 5,0 no 5, 3 atsauksmes', '3 darījumi'],
    ['lv', 12, 'Vērtējums 5,0 no 5, 12 atsauksmju', '12 darījumu'],
    ['ru', 1, 'Оценка 5,0 из 5, 1 отзыв', '1 сделка'],
    ['ru', 3, 'Оценка 5,0 из 5, 3 отзыва', '3 сделки'],
    ['ru', 12, 'Оценка 5,0 из 5, 12 отзывов', '12 сделок'],
  ] as const)('counts in %s: %i', (locale, count, name, deals) => {
    renderCard(
      <RatingCard user={user({ completedDeals: count })} reviews={page({ average: 5, total: count })} />,
      locale,
    );
    expect(screen.getByRole('button')).toHaveAccessibleName(name);
    expect(card()).toHaveTextContent(deals);
  });

  it('draws each value as its share of all reviews; a value nobody gave has no bar and no zero', () => {
    renderCard(
      <RatingCard
        user={user()}
        reviews={page({ total: 400, breakdown: { 1: 1, 2: 0, 3: 39, 4: 60, 5: 300 } })}
      />,
    );
    expect(bars()).toEqual({ 5: '75%', 4: '15%', 3: '9.75%', 1: '0.25%' });
    const rows = within(card()).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('5 stars: 300 reviews');
    expect(rows[3]).toHaveTextContent('1 star: 1 review');
    expect(card().querySelector('li[aria-hidden]')!.lastElementChild).toBeEmptyDOMElement();
  });

  it('stands on the profile’s own numbers when the reviews did not load', () => {
    renderCard(<RatingCard user={user()} reviews={null} />);
    expect(screen.getByRole('button')).toHaveAccessibleName('Rated 4.8 out of 5, 12 reviews');
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('figure')).toBeNull();
  });

  it.each(['click', 'Enter'])('opens the Reviews tab on %s and moves the focus to its panel', async (how) => {
    const visitor = userEvent.setup();
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const { client } = fakeApi({
      ...meRoute(null),
      'GET /api/v1/users/owner-1/shops': { status: 200, body: { items: [] } },
      'GET /api/v1/users/owner-1/reviews': { status: 200, body: page() },
    });
    renderWithSession(
      <>
        <RatingCard user={user()} reviews={page()} />
        <ProfileTabs listings={[catalogItem()]} name="Jānis" userId="owner-1" reviewCount={12} />
      </>,
      { client, hasSession: false },
    );
    const open = screen.getByRole('button', { name: /^Rated/ });
    if (how === 'click') await visitor.click(open);
    else {
      open.focus();
      await visitor.keyboard('{Enter}');
    }
    expect(screen.getByRole('tab', { name: /^Reviews/ })).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('tabpanel', { name: /^Reviews/ });
    expect(panel).toHaveFocus();
    expect(scrolled).toHaveBeenCalled();
    await waitFor(() => expect(panel).toHaveTextContent('An older one, about the saw.'));
    window.history.replaceState(null, '', '/');
  });

  it('fills the panel at once with the reviews it already has, before the API answers', async () => {
    const visitor = userEvent.setup();
    Element.prototype.scrollIntoView = vi.fn();
    const { client } = fakeApi({
      ...meRoute(null),
      'GET /api/v1/users/owner-1/shops': { status: 200, body: { items: [] } },
      'GET /api/v1/users/owner-1/reviews': () => new Promise<never>(() => {}),
    });
    renderWithSession(
      <>
        <RatingCard user={user()} reviews={page()} />
        <ProfileTabs listings={[catalogItem()]} name="Jānis" userId="owner-1" reviewCount={12} />
      </>,
      { client, hasSession: false },
    );
    await visitor.click(screen.getByRole('button', { name: /^Rated/ }));
    expect(screen.getByRole('tabpanel', { name: /^Reviews/ })).toHaveTextContent('An older one');
    window.history.replaceState(null, '', '/');
  });
});
