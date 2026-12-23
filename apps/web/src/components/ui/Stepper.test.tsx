import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Stepper } from './Stepper';

function Price({ start = 30, onChange }: { start?: number; onChange?: (value: number) => void }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <Stepper
        label="Your price a day"
        value={value}
        min={1}
        max={500}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
        lessLabel="One euro less"
        moreLabel="One euro more"
        prefix="€"
        hint="From €1 to €500"
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

const field = () => screen.getByRole('textbox', { name: 'Your price a day' });
const value = () => screen.getByTestId('value').textContent;

describe('Stepper', () => {
  it('is a named numeric field between two named buttons, its limits read with it', () => {
    render(<Price />);
    expect(field()).toHaveValue('30');
    expect(field()).toHaveAttribute('inputmode', 'numeric');
    expect(field()).toHaveAccessibleDescription('From €1 to €500');
    expect(screen.getByRole('button', { name: 'One euro less' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'One euro more' })).toBeEnabled();
  });

  it('moves by one with − and +, and stops at the limits', async () => {
    const user = userEvent.setup();
    render(<Price start={2} />);
    await user.click(screen.getByRole('button', { name: 'One euro less' }));
    expect(value()).toBe('1');
    expect(screen.getByRole('button', { name: 'One euro less' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'One euro more' }));
    expect(value()).toBe('2');
  });

  it('disables + at the top', () => {
    render(<Price start={500} />);
    expect(screen.getByRole('button', { name: 'One euro more' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'One euro less' })).toBeEnabled();
  });

  it('counts a typed whole price at once', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Price onChange={onChange} />);
    await user.clear(field());
    await user.type(field(), '25');
    expect(value()).toBe('25');
    expect(onChange).toHaveBeenLastCalledWith(25);
  });

  it.each([
    ['', '30'],
    ['0', '1'],
    ['900', '500'],
    ['abc', '30'],
  ])('ends “%s” as a valid price when the field is left (%s)', async (typed, settled) => {
    const user = userEvent.setup();
    render(<Price />);
    await user.clear(field());
    if (typed) await user.type(field(), typed);
    await user.tab();
    expect(value()).toBe(settled);
    expect(field()).toHaveValue(settled);
  });

  it('settles on Enter too, and the arrow keys step the value', () => {
    render(<Price />);
    fireEvent.change(field(), { target: { value: '1200' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(field()).toHaveValue('500');
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    expect(value()).toBe('499');
    fireEvent.keyDown(field(), { key: 'ArrowUp' });
    expect(value()).toBe('500');
  });

  it('stops at 320px by default, and spans its column when wide; the name takes extra classes', () => {
    const { unmount } = render(<Price />);
    expect(document.querySelector('[data-stepper]')!.className).toContain('max-w-80');
    unmount();
    render(
      <Stepper
        wide
        labelClassName="px-5"
        label="Price"
        value={3}
        min={1}
        max={9}
        onChange={() => {}}
        lessLabel="Less"
        moreLabel="More"
      />,
    );
    const field = document.querySelector('[data-stepper]')!;
    expect(field.className).toContain('w-full');
    expect(field.className).not.toContain('max-w-80');
    expect(screen.getByText('Price').className).toBe('type-label px-5');
  });
});
