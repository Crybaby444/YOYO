import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CodeInput } from './CodeInput';

function Harness({ onComplete = () => {} }: { onComplete?: (code: string) => void }) {
  const [value, setValue] = useState('');
  return <CodeInput label="Code" value={value} onChange={setValue} onComplete={onComplete} />;
}

const field = () => screen.getByLabelText('Code');
const cells = () => Array.from(document.querySelectorAll('[data-code-cell]'));

describe('CodeInput', () => {
  it('is one numeric one-time-code field drawn as six boxes', () => {
    render(<Harness />);
    expect(field()).toHaveAttribute('inputmode', 'numeric');
    expect(field()).toHaveAttribute('autocomplete', 'one-time-code');
    expect(cells()).toHaveLength(6);
  });

  it('fills the boxes one by one as digits are typed (the next box is the active one) and ignores letters', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(field(), '4a8');
    expect(field()).toHaveValue('48');
    expect(cells().map((c) => c.textContent)).toEqual(['4', '8', '', '', '', '']);
    expect(cells()[2]).toHaveAttribute('data-active', 'true');
  });

  it('fills all six from a paste, even with spaces or a dash, and reports the full code once', async () => {
    const onComplete = vi.fn();
    render(<Harness onComplete={onComplete} />);
    fireEvent.change(field(), { target: { value: '482 916' } });
    expect(cells().map((c) => c.textContent)).toEqual(['4', '8', '2', '9', '1', '6']);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('482916');
    fireEvent.change(field(), { target: { value: '482-9167' } });
    expect(field()).toHaveValue('482916');
  });

  it('goes back a box with Backspace', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(field(), '123');
    await user.keyboard('{Backspace}');
    expect(cells().map((c) => c.textContent)).toEqual(['1', '2', '', '', '', '']);
    expect(cells()[2]).toHaveAttribute('data-active', 'true');
  });

  it('reports the code when the sixth digit is typed', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<Harness onComplete={onComplete} />);
    await user.type(field(), '12345');
    expect(onComplete).not.toHaveBeenCalled();
    await user.type(field(), '6');
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('123456');
  });
});
