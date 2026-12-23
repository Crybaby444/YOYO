import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { availableItem } from '@/test/catalog';
import { renderWithIntl } from '@/test/render';
import { initials, OwnerCard } from './OwnerCard';

describe('OwnerCard', () => {
  // Owner, 2026-12-10: name and avatar link to the profile; no confirmation chips, no deal count,
  // no "No reviews yet", no "More from" link and no answer time (D10, 2026-12-11).
  it('shows what everyone may see, with name and avatar linking to the profile, and nothing more', () => {
    const owner = {
      ...availableItem().owner,
      phoneVerified: true,
      identityVerified: true,
      responseMinutes: 25,
    };
    const { container } = renderWithIntl(<OwnerCard owner={owner} />);
    const name = screen.getByRole('link', { name: 'Jānis Ozols' });
    expect(screen.getByRole('heading', { name: 'Jānis Ozols' })).toContainElement(name);
    expect(name).toHaveAttribute('href', '/u/owner-1');
    // The avatar goes to the same profile but is not a tab stop of its own.
    const avatar = container.querySelector('a[aria-hidden="true"]');
    expect(avatar).toHaveAttribute('href', '/u/owner-1');
    expect(avatar).toHaveAttribute('tabindex', '-1');
    expect(avatar).toHaveTextContent('JO');
    expect(screen.getByText('Rīga · on Yoyo since March 2026')).toBeInTheDocument();
    for (const gone of [
      en.item.owner.emailVerified,
      en.item.owner.phoneVerified,
      en.item.owner.identityVerified,
      en.item.owner.noReviews,
      en.item.owner.answers.hour,
      '2 deals',
    ]) {
      expect(screen.queryByText(gone)).toBeNull();
    }
    expect(screen.queryByRole('link', { name: /More from/ })).toBeNull();
    expect(screen.getAllByRole('link', { hidden: true })).toHaveLength(2);
    // No rating line before the first review.
    expect(container.querySelector('[data-owner-rating]')).toBeNull();
    // No email or phone (the public @username is fine).
    expect((container.textContent ?? '').replace('@janis.o', '')).not.toMatch(/@|\+371/);
    expect(container.textContent).toContain('@janis.o');
  });

  it('shows the rating and the number of reviews once there are reviews', () => {
    const { container } = renderWithIntl(
      <OwnerCard owner={{ ...availableItem().owner, rating: 4.5, reviewCount: 3 }} />,
    );
    const rating = container.querySelector('[data-owner-rating]');
    expect(rating).not.toBeNull();
    expect(rating).toHaveTextContent('4.5');
    expect(rating).toHaveTextContent('3 reviews');
  });

  it('says only "On Yoyo since" when the city is unknown', () => {
    renderWithIntl(<OwnerCard owner={{ ...availableItem().owner, city: null }} />);
    expect(screen.getByText('On Yoyo since March 2026')).toBeInTheDocument();
  });

  it('makes initials of up to two words', () => {
    expect(initials('anna bērziņa kalniņa')).toBe('AB');
    expect(initials('Ēriks')).toBe('Ē');
  });
});
