import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ItemsGrid } from './ItemsGrid';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/u/owner-1',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const items = (count: number) =>
  Array.from({ length: count }, (_, i) => catalogItem({ id: `item-${i}`, title: `Thing ${i}` }));
const show = (count: number, total = count, userId = `owner-${count}`) =>
  renderWithSession(<ItemsGrid items={items(count)} total={total} userId={userId} name="Jānis" />, {
    client: fakeApi(meRoute(null)).client,
    hasSession: false,
  });
const links = () => screen.getAllByRole('link', { name: /^Thing/ });

describe('ItemsGrid', () => {
  it('shows each item with its price a day and its title, and marks an example', () => {
    renderWithSession(
      <ItemsGrid items={[catalogItem({ demo: true })]} total={1} userId="owner-1" name="Jānis" />,
      { client: fakeApi(meRoute(null)).client, hasSession: false },
    );
    const item = within(screen.getByRole('listitem'));
    expect(item.getByRole('link', { name: 'Cordless drill' })).toBeVisible();
    expect(item.getByText('€15 / day')).toBeVisible();
    expect(item.getByText(en.catalog.card.demo)).toBeVisible();
  });

  it('opens with 24 and adds the next 24, the first new one taking the focus; then says how many more there are', async () => {
    const user = userEvent.setup();
    const { unmount } = show(48, 50);
    expect(links()).toHaveLength(24);
    expect(screen.getByText('24 of 50')).toBeVisible();
    await user.click(screen.getByRole('button', { name: en.profile.showMore }));
    expect(links()).toHaveLength(48);
    expect(screen.getByRole('link', { name: 'Thing 24' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: en.profile.showMore })).toBeNull();
    // The API sends 48 at most: the grid does not pretend to be all of them.
    expect(screen.getByText('The newest 48 of 50 items are shown here.')).toBeVisible();

    // Back from an item: the same person's grid is as far open as it was left.
    unmount();
    show(48, 50);
    expect(links()).toHaveLength(48);
    expect(document.body).toHaveFocus();
  });

  it('has neither the button nor the note when everything is on the screen', () => {
    show(24);
    expect(links()).toHaveLength(24);
    expect(screen.queryByRole('button', { name: en.profile.showMore })).toBeNull();
    expect(screen.queryByText(/ of 24/)).toBeNull();
  });

  it('says in one quiet line that there is nothing', () => {
    show(0);
    expect(screen.getByText('Jānis has nothing for rent right now.')).toBeVisible();
    expect(screen.queryByRole('list')).toBeNull();
  });
});
