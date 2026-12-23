import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChosenInSight } from './ChosenInSight';

/** A row 200px wide of five links, 100px each with 10px between (jsdom has no layout); link `chosen` is the page's. */
function lay(chosen: number) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.tagName === 'UL') return new DOMRect(0, 0, 200, 40);
    return new DOMRect(Number(this.closest('li')!.dataset.at) * 110, 0, 100, 40);
  });
  const { container } = render(
    <ChosenInSight className="row">
      {[0, 1, 2, 3, 4].map((at) => (
        <li key={at} data-at={at}>
          <a href={`#${at}`} aria-current={at === chosen ? 'page' : undefined}>
            {at}
          </a>
        </li>
      ))}
    </ChosenInSight>,
  );
  return container.querySelector('ul')!.scrollLeft;
}

afterEach(() => vi.restoreAllMocks());

describe('ChosenInSight (the row of subcategories)', () => {
  it('stays at the start when the chosen link is already in sight', () => {
    expect(lay(0)).toBe(0);
  });

  it('scrolls to the start of a link, where the row snaps, so the chosen one is whole', () => {
    // 0–100 | 110–210 …: to show 110–210 and a little of the next, the row starts at link 1.
    expect(lay(1)).toBe(110);
    expect(lay(4)).toBe(440);
  });
});
