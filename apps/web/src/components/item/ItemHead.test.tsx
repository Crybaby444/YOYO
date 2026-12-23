import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { availableItem } from '@/test/catalog';
import { renderWithIntl } from '@/test/render';
import { ItemAnchors, ItemFactsLine, listingPromises } from './ItemHead';

const top = en.item.top;

describe('ItemFactsLine', () => {
  it('reads category · condition · min–max days · district, city', () => {
    const { listing } = availableItem();
    renderWithIntl(<ItemFactsLine listing={{ ...listing, condition: 'GOOD' }} categoryName="Tools" />);
    const line = document.querySelector('[data-facts-line]')!;
    expect(line.textContent).toBe('Tools · Good condition · 1–30 days · Centrs, Rīga');
  });

  it('leaves out what the listing does not have, and says one length once', () => {
    const { listing } = availableItem();
    renderWithIntl(
      <ItemFactsLine
        listing={{ ...listing, condition: null, district: null, minDays: 3, maxDays: 3 }}
        categoryName={undefined}
      />,
    );
    expect(document.querySelector('[data-facts-line]')!.textContent).toBe('3 days · Rīga');
  });
});

describe('ItemAnchors', () => {
  it('Photos and Map lead to the gallery and the Where section', () => {
    renderWithIntl(<ItemAnchors hasPlace />);
    expect(screen.getByRole('link', { name: top.photos })).toHaveAttribute('href', '#photos');
    expect(screen.getByRole('link', { name: top.map })).toHaveAttribute('href', '#where');
  });

  it('no Map without a place to show', () => {
    renderWithIntl(<ItemAnchors hasPlace={false} />);
    expect(screen.queryByRole('link', { name: top.map })).toBeNull();
  });
});

describe('listingPromises', () => {
  it("the owner's checked ID only when it is true, the deposit only when there is one", () => {
    const item = availableItem();
    expect(listingPromises({ ...item, owner: { ...item.owner, identityVerified: true } })).toEqual({
      ownerChecked: item.owner.name,
      promises: ['deposit', 'contract'],
    });
    expect(
      listingPromises({
        ...item,
        owner: { ...item.owner, identityVerified: false },
        listing: { ...item.listing, depositCents: 0 },
      }),
    ).toEqual({ ownerChecked: undefined, promises: ['contract'] });
  });
});
