import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveColor, toHex } from './resolve-color';

describe('toHex', () => {
  it('turns the browser’s rgb()/rgba() and hex into #rrggbb', () => {
    expect(toHex('rgb(11, 14, 25)')).toBe('#0b0e19');
    expect(toHex('rgba(244, 241, 230, 0.6)')).toBe('#f4f1e6');
    expect(toHex('rgb(244 241 230)')).toBe('#f4f1e6');
    expect(toHex('#F4F1E6')).toBe('#f4f1e6');
  });

  it('gives null for what it cannot read (an unresolved light-dark(), empty)', () => {
    expect(toHex('light-dark(#0a0b0e, #f4f1e6)')).toBeNull();
    expect(toHex('')).toBeNull();
  });
});

describe('resolveColor', () => {
  afterEach(() => vi.restoreAllMocks());

  it('paints a probe with the token and reads its computed colour, then removes the probe', () => {
    const seen: string[] = [];
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      seen.push((el as HTMLElement).style.color);
      expect(document.documentElement.contains(el)).toBe(true);
      return { color: 'rgb(11, 14, 25)' } as CSSStyleDeclaration;
    });
    expect(resolveColor('--canvas', '#f4f1e6')).toBe('#0b0e19');
    expect(seen).toEqual(['var(--canvas)']);
    expect(document.querySelectorAll('[aria-hidden]')).toHaveLength(0);
  });

  it('falls back when the browser cannot resolve the token', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ color: '' } as CSSStyleDeclaration);
    expect(resolveColor('--ink', '#0a0b0e')).toBe('#0a0b0e');
  });

  it('resolves inside the given scope (an element with its own colour scheme)', () => {
    const scope = document.createElement('div');
    document.body.appendChild(scope);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      expect(el.parentElement).toBe(scope);
      return { color: 'rgb(10, 11, 14)' } as CSSStyleDeclaration;
    });
    expect(resolveColor('--ink', '#000000', scope)).toBe('#0a0b0e');
    scope.remove();
  });
});
