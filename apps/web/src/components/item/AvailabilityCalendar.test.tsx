import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { renderWithIntl } from '@/test/render';
import { AvailabilityCalendar } from './AvailabilityCalendar';

const BLOCKED = [{ start: '2026-12-10', end: '2026-12-11' }];

describe('AvailabilityCalendar', () => {
  it('shows the current month read-only: taken days named and struck, past days named, nothing to press', () => {
    renderWithIntl(<AvailabilityCalendar blocked={BLOCKED} today="2026-12-05" maxAdvanceDays={180} />);
    const month = screen.getByRole('table', { name: 'December 2026' });
    expect(within(month).queryAllByRole('button')).toHaveLength(0);
    expect(
      within(month).getByLabelText(new RegExp(`10 December 2026, ${en.rangeCalendar.taken}`)),
    ).toHaveClass('line-through');
    expect(
      within(month).getByLabelText(new RegExp(`11 December 2026, ${en.rangeCalendar.taken}`)),
    ).toBeInTheDocument();
    expect(
      within(month).getByLabelText(new RegExp(`4 December 2026, ${en.rangeCalendar.past}`)),
    ).toBeInTheDocument();
    expect(
      within(month).getByLabelText(new RegExp(`12 December 2026, ${en.item.availability.free}`)),
    ).toBeInTheDocument();
  });

  it('moves by month, not before this one and not past the booking horizon', () => {
    renderWithIntl(<AvailabilityCalendar blocked={[]} today="2026-12-05" maxAdvanceDays={40} />);
    const previous = screen.getByRole('button', { name: en.rangeCalendar.previous });
    const next = screen.getByRole('button', { name: en.rangeCalendar.next });
    expect(previous).toBeDisabled();
    fireEvent.click(next);
    expect(screen.getByRole('table', { name: 'January 2027' })).toBeInTheDocument();
    // 5 Dec + 40 days = 14 Jan: January is the last month that can be booked.
    expect(next).toBeDisabled();
    expect(screen.getByLabelText(/20 January 2027, /)).toHaveAccessibleName(
      `Wednesday, 20 January 2027, ${en.rangeCalendar.tooFar}`,
    );
  });
});
