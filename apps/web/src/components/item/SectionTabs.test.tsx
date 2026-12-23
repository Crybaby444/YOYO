import type { AttributeDef } from '@yoyo/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { availableItem } from '@/test/catalog';
import { renderWithIntl } from '@/test/render';
import { listingSections, SECTION_ORDER } from './sections';
import { SectionTabs } from './SectionTabs';

const tabs = en.item.sections;
const power: AttributeDef = {
  key: 'power',
  type: 'TEXT',
  required: false,
  unit: null,
  labels: { en: 'Power', lv: 'Jauda', ru: 'Мощность' },
  options: null,
};

describe('listingSections: only sections with content get a tab', () => {
  it('keeps the concept order with everything there', () => {
    const item = availableItem({
      condition: 'GOOD',
      rules: { preset: [], custom: ['Return it clean'] },
    });
    expect(listingSections({ ...item, reviewCount: 3 }, [])).toEqual([...SECTION_ORDER]);
    expect(SECTION_ORDER).toEqual([
      'about',
      'details',
      'rules',
      'price',
      'cancellation',
      'owner',
      'how',
      'availability',
      'reviews',
    ]);
  });

  it('leaves out About without the owner’s words and Reviews without reviews', () => {
    const item = availableItem({ description: null, condition: 'GOOD' });
    const ids = listingSections(item, []);
    expect(ids).not.toContain('about');
    expect(ids).not.toContain('reviews');
  });

  it('shows Details for a known attribute even without a condition, and not for an unknown one', () => {
    const known = availableItem({ condition: null, attributes: { power: '18 V' } });
    expect(listingSections(known, [power])).toContain('details');
    const unknown = availableItem({ condition: null, attributes: { legacy: 'x', power: '' } });
    expect(listingSections(unknown, [power])).not.toContain('details');
  });

  it('shows Rules for own rules or a pick-up place, and leaves it out with neither', () => {
    const placeOnly = availableItem({ rules: { preset: [], custom: [] } });
    expect(listingSections(placeOnly, [])).toContain('rules');
    const nothing = availableItem({ rules: { preset: [], custom: [] }, city: null, district: null });
    expect(listingSections(nothing, [])).not.toContain('rules');
  });
});

describe('SectionTabs', () => {
  it('links each shown section by its anchor, in order, and marks the first as current', () => {
    renderWithIntl(<SectionTabs ids={['about', 'price', 'reviews']} />);
    const nav = screen.getByRole('navigation', { name: tabs.label });
    const links = screen.getAllByRole('link');
    expect(nav).toContainElement(links[0]!);
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      [tabs.about, '#about'],
      [tabs.price, '#price'],
      [tabs.reviews, '#reviews'],
    ]);
    expect(links[0]).toHaveAttribute('aria-current', 'location');
    expect(links[1]).not.toHaveAttribute('aria-current');
  });

  it('marks the section that has scrolled under the tabs (scroll-spy)', async () => {
    document.body.innerHTML = '';
    const tops: Record<string, number> = { about: -900, price: 40, reviews: 900 };
    for (const id of Object.keys(tops)) {
      const section = document.createElement('section');
      section.id = id;
      section.getBoundingClientRect = () => ({ top: tops[id]! }) as DOMRect;
      document.body.append(section);
    }
    renderWithIntl(<SectionTabs ids={['about', 'price', 'reviews']} />);
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    await waitFor(() =>
      expect(screen.getByRole('link', { name: tabs.price })).toHaveAttribute('aria-current', 'location'),
    );
    expect(screen.getByRole('link', { name: tabs.about })).not.toHaveAttribute('aria-current');
  });
});
