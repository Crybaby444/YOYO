import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countShift, PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('composes the head on the centre axis from 640px, on the left edge of a phone (owner, 2026-11-29 and 2026-12-22)', () => {
    render(
      <PageHeader
        title="Catalog"
        count={12}
        crumbs={<nav aria-label="Crumbs">Home</nav>}
        action={<button type="button">Act</button>}
      />,
    );
    const header = screen.getByRole('banner');
    expect(header).toHaveAttribute('data-align', 'center');
    expect(header).toHaveClass('items-start', 'sm:items-center', 'sm:text-center');
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('sm:text-center');
    // The actions sit under the title, centred, not pushed to the right edge; on a phone they start on the left edge with it.
    expect(screen.getByRole('button', { name: 'Act' }).parentElement).toHaveClass('sm:justify-center');
  });

  it('keeps the start-aligned head where a page asks for it', () => {
    render(<PageHeader title="Deal" align="start" />);
    const header = screen.getByRole('banner');
    expect(header).toHaveAttribute('data-align', 'start');
    expect(header).not.toHaveClass('items-center');
  });

  it('sizes a hyphenated title with a count as one piece: it stays on one line', () => {
    const { rerender } = render(<PageHeader title="Косилки-роботы" />);
    const chars = () =>
      screen
        .getByRole('heading', { level: 1 })
        .querySelector<HTMLElement>('[style]')!
        .style.getPropertyValue('--fit-chars');
    expect(chars()).toBe('8');
    rerender(<PageHeader title="Косилки-роботы" count={2} />);
    expect(chars()).toBe('16');
  });

  it('lets what works on the whole page span the full width under a centred head', () => {
    render(
      <PageHeader title="Tools">
        <p>Chips</p>
      </PageHeader>,
    );
    expect(screen.getByText('Chips').parentElement).toHaveClass('w-full');
  });

  it('shows no zero beside the title: a count appears once there is something to count', () => {
    render(<PageHeader title="Messages" count={0} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Messages');
  });

  it('moves only a count that ends in 1 (its figure has empty room at the right)', () => {
    expect([5, 12, 40, '9'].map(countShift)).toEqual([0, 0, 0, 0]);
    for (const count of [1, 21, 101]) expect(countShift(count)).toBeGreaterThan(0.02);
  });
});
