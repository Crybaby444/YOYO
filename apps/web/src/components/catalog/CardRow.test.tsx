import { describe, expect, it, vi } from 'vitest';
import { catalogItem } from '@/test/catalog';
import { fakeApi, meRoute } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { CardRow } from './CardRow';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/search',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const items = [catalogItem({ id: 'a', categoryId: 'cat-1' }), catalogItem({ id: 'b', categoryId: null })];
const render = (columns?: 3 | 4) =>
  renderWithSession(<CardRow items={items} columns={columns} categories={{ 'cat-1': 'Drills' }} />, {
    client: fakeApi(meRoute(null)).client,
    hasSession: false,
  });

describe('CardRow (T-100)', () => {
  it('four to a line from lg by default', () => {
    const { container } = render();
    expect(container.querySelector('ul')).toHaveAttribute('data-columns', '4');
    expect(container.querySelector('li')!.className).toContain('lg:w-[calc((100%-3rem)/4)]');
  });

  it('three to a line from lg beside the map', () => {
    const { container } = render(3);
    expect(container.querySelector('ul')).toHaveAttribute('data-columns', '3');
    expect(container.querySelector('li')!.className).toContain('lg:w-[calc((100%-2rem)/3)]');
  });

  it('gives each card its category name for the meta line', () => {
    const { container } = render();
    const metas = [...container.querySelectorAll('[data-card-meta]')].map((m) => m.textContent);
    expect(metas).toEqual(['Drills']);
  });
});
