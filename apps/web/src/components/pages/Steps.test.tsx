import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Steps } from './Steps';

describe('Steps', () => {
  it('numbers the items in order as an ordered list, with their texts and facts', () => {
    render(
      <Steps
        label="How to rent"
        items={[
          { title: 'Send a request', body: 'Pick whole days.' },
          { title: 'Sign and pay', facts: ['Contract in Yoyo', 'Deposit held'] },
          { title: 'Bring it back' },
        ]}
      />,
    );
    const list = screen.getByRole('list', { name: 'How to rent' });
    expect(list.tagName).toBe('OL');
    const items = within(list)
      .getAllByRole('listitem', { name: undefined })
      .filter((li) => li.parentElement === list);
    expect(items).toHaveLength(3);
    expect(items.map((li) => li.querySelector('[data-step-number]')?.textContent)).toEqual(['1', '2', '3']);
    expect(within(items[0]!).getByRole('heading', { level: 3 })).toHaveTextContent('Send a request');
    expect(within(items[0]!).getByText('Pick whole days.')).toBeInTheDocument();
    expect(
      within(items[1]!)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Contract in Yoyo', 'Deposit held']);
    expect(within(items[2]!).queryByRole('list')).toBeNull();
  });

  it('takes the heading level of the page it is on', () => {
    render(<Steps label="Steps" headingLevel={4} items={[{ title: 'One' }]} />);
    expect(screen.getByRole('heading', { level: 4, name: 'One' })).toBeInTheDocument();
  });
});
