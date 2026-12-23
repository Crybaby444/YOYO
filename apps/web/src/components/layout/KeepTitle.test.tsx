import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A new document for every test: the component remembers whether this one has had a title.
let KeepTitle: typeof import('./KeepTitle').KeepTitle;
beforeEach(async () => {
  vi.resetModules();
  ({ KeepTitle } = await import('./KeepTitle'));
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const titles = () => document.querySelectorAll('title').length;

function putTitle(text: string, parent: HTMLElement = document.head) {
  const title = document.createElement('title');
  title.textContent = text;
  parent.append(title);
  return title;
}

afterEach(() => {
  document.querySelectorAll('title, meta[name="late"]').forEach((element) => element.remove());
});

describe('KeepTitle', () => {
  it('stands in with the new page’s heading while the title is missing, then steps aside', async () => {
    const old = putTitle('Old page · Yoyo');
    render(
      <>
        <KeepTitle />
        <h1>New page</h1>
      </>,
    );
    old.remove();
    await settle();
    expect(document.title).toBe('New page');

    putTitle('New page · Yoyo');
    await settle();
    expect(document.title).toBe('New page · Yoyo');
    expect(titles()).toBe(1);
  });

  it('keeps the last title when the page has no heading', async () => {
    const old = putTitle('Old page · Yoyo');
    render(<KeepTitle />);
    old.remove();
    await settle();
    expect(document.title).toBe('Old page · Yoyo');
  });

  it('never stands in before the page’s own first title, which may stream into the body', async () => {
    render(
      <>
        <KeepTitle />
        <h1>New page</h1>
      </>,
    );
    const meta = document.createElement('meta');
    meta.name = 'late';
    document.head.append(meta);
    await settle();
    expect(titles()).toBe(0);

    const first = putTitle('New page · Yoyo', document.body);
    await settle();
    expect([...document.querySelectorAll('title')]).toEqual([first]);

    // From then on a missing title is stood in for, also when it was the one in the body.
    first.remove();
    await settle();
    expect(titles()).toBe(1);
    expect(document.title).toBe('New page');
  });

  it('still knows the page had a title when the layout mounts afresh without one', async () => {
    const old = putTitle('Old page · Yoyo');
    const { unmount } = render(<KeepTitle />);
    unmount();
    old.remove();
    render(<KeepTitle />);
    await settle();
    expect(document.title).toBe('Old page · Yoyo');
    expect(titles()).toBe(1);
  });

  it('does nothing when one title replaces another at once, and cleans up after itself', async () => {
    const old = putTitle('One');
    const { unmount } = render(<KeepTitle />);
    old.remove();
    const next = putTitle('Two');
    await settle();
    expect(document.title).toBe('Two');
    expect(titles()).toBe(1);

    next.remove();
    await settle();
    expect(titles()).toBe(1);
    unmount();
    expect(titles()).toBe(0);
  });
});
