import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StickySide } from './StickySide';

function renderWithHeight(height: number, screenHeight: number) {
  vi.stubGlobal('innerHeight', screenHeight);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(height);
  render(
    <StickySide>
      <p>box</p>
    </StickySide>,
  );
  return screen.getByRole('complementary');
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('StickySide', () => {
  it('a column that fits the screen sticks under the header', () => {
    expect(renderWithHeight(600, 1000).style.top).toBe('96px');
  });

  it('a taller column sticks by its end, 24px above the bottom of the screen', () => {
    expect(renderWithHeight(1300, 1000).style.top).toBe('-324px');
  });

  it('is sticky only from the laptop width, nothing scrolls inside it', () => {
    const side = renderWithHeight(600, 1000);
    expect(side.className).toMatch(/\blg:sticky\b/);
    expect(side.className).not.toMatch(/overflow/);
  });
});
