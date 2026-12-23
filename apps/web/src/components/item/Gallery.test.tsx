import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ListingPhoto } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { availableItem } from '@/test/catalog';
import { renderWithIntl } from '@/test/render';
import { Gallery } from './Gallery';

const g = en.item.gallery;
const photos = availableItem().listing.photos;

/** `count` photos, made from the fixture's three (fresh ids and urls). */
function some(count: number): ListingPhoto[] {
  return Array.from({ length: count }, (_, at) => ({
    ...photos[at % photos.length]!,
    id: `p${at + 1}`,
    urls: { thumb: `/t${at + 1}`, card: `/c${at + 1}`, full: `/f${at + 1}` },
  }));
}

const gallery = () => document.querySelector<HTMLElement>('[data-gallery]')!;
const tiles = () => within(gallery()).getAllByRole('listitem');

describe('Gallery', () => {
  it('says so when there are no photos', () => {
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={[]} />);
    expect(screen.getByText(g.noPhotos)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('one photo: one wide tile, full screen, no counter', () => {
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={some(1)} />);
    expect(gallery()).toHaveAttribute('data-layout', 'one');
    expect(tiles()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeInTheDocument();
    expect(document.querySelector('[data-gallery-counter]')).toBeNull();
  });

  it('two photos: two tiles side by side', () => {
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={some(2)} />);
    expect(gallery()).toHaveAttribute('data-layout', 'two');
    expect(tiles()).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'All 2 photos' })).toBeInTheDocument();
  });

  it('three or more: a mosaic of one big and two, the rest only in the phone swipe and full screen', () => {
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={some(5)} />);
    expect(gallery()).toHaveAttribute('data-layout', 'mosaic');
    const all = tiles();
    expect(all).toHaveLength(5);
    // From the laptop width only the first three are tiles of the mosaic.
    expect(all.slice(0, 3).every((tile) => !tile.className.includes('lg:hidden'))).toBe(true);
    expect(all.slice(3).every((tile) => tile.className.includes('lg:hidden'))).toBe(true);
    expect(screen.getByRole('button', { name: 'All 5 photos' })).toBeInTheDocument();
  });

  it('only the first photo is the shared cover and loads first', () => {
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={photos} />);
    expect(screen.getByAltText('Drill, photo 1 of 3')).toHaveAttribute('data-shared-photo');
    expect(screen.getByAltText('Drill, photo 1 of 3')).toHaveAttribute('fetchpriority', 'high');
    expect(screen.getByAltText('Drill, photo 2 of 3')).not.toHaveAttribute('data-shared-photo');
    expect(screen.getByAltText('Drill, photo 2 of 3')).toHaveAttribute('loading', 'lazy');
  });

  it('a tile opens the full screen at its own photo', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={photos} />);
    await user.click(screen.getByRole('button', { name: 'Show photo 2 of 3' }));
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
  });

  it('full screen: arrows move on, the counter follows, Esc closes and gives the focus back', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={photos} />);
    const open = screen.getByRole('button', { name: 'All 3 photos' });
    await user.click(open);
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: g.previous }));
    await user.click(screen.getByRole('button', { name: g.previous }));
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    // Esc is the dialog's own cancel event (jsdom has no native one).
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.queryByText('3 of 3')).toBeNull();
    expect(open).toHaveFocus();
  });

  it('phone swipe: the 1 / N counter follows the photo in view', () => {
    renderWithIntl(<Gallery listingId="l1" title="Drill" photos={photos} />);
    const counter = document.querySelector('[data-gallery-counter]')!;
    expect(counter).toHaveTextContent('1 / 3');
    const strip = within(gallery()).getByRole('list');
    Object.defineProperty(strip, 'clientWidth', { configurable: true, value: 300 });
    strip.scrollLeft = 300;
    fireEvent.scroll(strip);
    expect(counter).toHaveTextContent('2 / 3');
  });
});
