import type { AttributeDef } from '@yoyo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { availableItem } from '@/test/catalog';
import { renderWithIntl } from '@/test/render';
import en from '../../../messages/en.json';
import { attributeText, ItemFacts, ItemRules } from './ItemFacts';

const l = (en: string, lv = en, ru = en) => ({ en, lv, ru });
const DEFS: AttributeDef[] = [
  {
    key: 'power',
    type: 'SELECT',
    required: true,
    unit: null,
    labels: l('Power supply', 'Barošana', 'Питание'),
    options: [{ value: 'battery', labels: l('Battery', 'Akumulators', 'Аккумулятор') }],
  },
  { key: 'watts', type: 'NUMBER', required: false, unit: 'W', labels: l('Power'), options: null },
  {
    key: 'case',
    type: 'BOOLEAN',
    required: false,
    unit: null,
    labels: l('Case included', 'Ar somu', 'С кейсом'),
    options: null,
  },
  { key: 'gone', type: 'TEXT', required: false, unit: null, labels: l('Unused'), options: null },
];

describe('ItemFacts', () => {
  it('writes values in the page language: choices by label, numbers with units, yes/no', () => {
    const fmt = { yes: 'Jā', no: 'Nē', locale: 'lv' };
    expect(attributeText(DEFS[0]!, 'battery', fmt)).toBe('Akumulators');
    expect(attributeText(DEFS[1]!, 1200, fmt)).toBe('1200 W');
    expect(attributeText(DEFS[2]!, false, fmt)).toBe('Nē');
  });

  it('lists condition and known attributes, leaving out unknown values; no rules, no place', () => {
    const { listing } = availableItem({
      condition: 'GOOD',
      attributes: { power: 'battery', watts: 18, case: true, legacy: 'x' },
      rules: { preset: ['ID_AT_PICKUP'], custom: ['Atgriezt uzlādētu'] },
      contentLocale: 'lv',
    });
    renderWithIntl(<ItemFacts listing={listing} attributes={DEFS} />);
    expect(screen.getByText('Battery')).toBeInTheDocument();
    expect(screen.getByText('18 W')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('Good')).toBeInTheDocument();
    expect(screen.queryByText('Unused')).toBeNull();
    // Rules and the pick-up place have their own section now (ItemRules).
    expect(screen.queryByText('Show an ID at pickup')).toBeNull();
    expect(screen.queryByText(/Rīga/)).toBeNull();
  });
});

describe('ItemRules', () => {
  it('shows the pick-up place with the privacy line, and the owner’s rules in the item’s language', () => {
    const { listing } = availableItem({
      rules: { preset: ['ID_AT_PICKUP'], custom: ['Atgriezt uzlādētu'] },
      contentLocale: 'lv',
    });
    const { container } = renderWithIntl(<ItemRules listing={listing} />);
    expect(screen.getByRole('heading', { level: 2, name: en.item.facts.rules })).toBeInTheDocument();
    expect(screen.getByText(en.item.facts.pickup)).toBeInTheDocument();
    expect(screen.getByText('Centrs, Rīga')).toBeInTheDocument();
    // One privacy line, the canonical one.
    expect(
      screen.getByText('Only the district is public. You agree the exact place with the owner in the chat.'),
    ).toBeInTheDocument();
    expect(container.querySelector('#where dd')!.children).toHaveLength(2);
    // The Map chip under the photos leads here.
    expect(container.querySelector('#where')).toContainElement(screen.getByText('Centrs, Rīga'));
    expect(screen.getByText(en.item.facts.ownRules)).toBeInTheDocument();
    expect(screen.getByText('Show an ID at pickup')).toBeInTheDocument();
    expect(screen.getByText('Atgriezt uzlādētu')).toHaveAttribute('lang', 'lv');
  });

  it('leaves out the rules row without rules, and the place row without a place', () => {
    const noRules = availableItem({ rules: { preset: [], custom: [] } });
    const { unmount } = renderWithIntl(<ItemRules listing={noRules.listing} />);
    expect(screen.queryByText(en.item.facts.ownRules)).toBeNull();
    expect(screen.getByText(en.item.facts.pickup)).toBeInTheDocument();
    unmount();
    const noPlace = availableItem({ city: null, district: null, rules: { preset: [], custom: ['Clean'] } });
    renderWithIntl(<ItemRules listing={noPlace.listing} />);
    expect(screen.queryByText(en.item.facts.pickup)).toBeNull();
    expect(screen.getByText('Clean')).toBeInTheDocument();
  });
});
