import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { FaqList, FaqTopics, type FaqGroup } from './FaqList';

const GROUPS: FaqGroup[] = [
  {
    id: 'money',
    title: 'Money',
    items: [
      { id: 'cost', question: 'How much does it cost?', answer: 'Listing is free.' },
      { id: 'deposit', question: 'What about the deposit?', answer: 'It is frozen.' },
    ],
  },
  {
    id: 'account',
    title: 'Account',
    items: [{ id: 'delete', question: 'How do I delete it?', answer: 'In settings.' }],
  },
];

afterEach(() => window.history.replaceState(null, '', '/'));

describe('FaqList', () => {
  it('groups the questions under their headings, each closed at first', () => {
    render(<FaqList groups={GROUPS} />);
    const money = screen.getByRole('region', { name: 'Money' });
    expect(within(money).getAllByRole('group')).toHaveLength(2);
    expect(screen.getByText('Listing is free.')).not.toBeVisible();
  });

  // The keyboard (Enter / Space on the summary) is the browser's own; e2e/service-pages.spec.ts checks it.
  it('opens a question when its summary is pressed', async () => {
    const user = userEvent.setup();
    render(<FaqList groups={GROUPS} />);
    await user.click(screen.getByText('How much does it cost?'));
    expect(screen.getByText('Listing is free.')).toBeVisible();
  });

  it('lets one question of a group be open at a time', () => {
    const { container } = render(<FaqList groups={GROUPS} />);
    const names = [...container.querySelectorAll('details')].map((details) => details.getAttribute('name'));
    expect(names).toEqual(['faq-money', 'faq-money', 'faq-account']);
  });

  it('opens the question a link points at (#delete)', () => {
    window.history.replaceState(null, '', '/faq#delete');
    const { container } = render(<FaqList groups={GROUPS} />);
    expect(container.querySelector('#delete')).toHaveAttribute('open');
    expect(container.querySelector('#cost')).not.toHaveAttribute('open');
  });

  it('gives each group an anchor of its own, apart from the question anchors', () => {
    const { container } = render(<FaqList groups={GROUPS} />);
    expect([...container.querySelectorAll('section')].map((section) => section.id)).toEqual([
      'topic-money',
      'topic-account',
    ]);
  });
});

describe('FaqTopics', () => {
  it('links every group by its anchor, in order, as one named navigation', () => {
    render(<FaqTopics groups={GROUPS} label="Topics" />);
    const nav = screen.getByRole('navigation', { name: 'Topics' });
    expect(nav).toHaveAttribute('id', 'topics');
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Money', '#topic-money'],
      ['Account', '#topic-account'],
    ]);
  });

  it('is a sideways-scrolling row of pills on a phone and a sticky column from lg', () => {
    render(<FaqTopics groups={GROUPS} label="Topics" />);
    const nav = screen.getByRole('navigation', { name: 'Topics' });
    expect(nav).toHaveClass('lg:sticky');
    const list = within(nav).getByRole('list');
    expect(list).toHaveClass('overflow-x-auto', 'lg:flex-col');
    expect(within(nav).getAllByRole('link')[0]).toHaveClass('rounded-pill');
  });
});

describe('an answer with a way to the full rule', () => {
  it('ends with a link to it, in the page’s language', () => {
    const groups: FaqGroup[] = [
      {
        id: 'disputes',
        title: 'Deposit',
        items: [
          {
            id: 'deposit',
            question: 'What happens to the deposit?',
            answer: 'Yoyo holds it.',
            link: { label: 'How the deposit works', href: '/how-it-works#deposit' },
          },
        ],
      },
    ];
    renderWithIntl(<FaqList groups={groups} />, 'lv');
    const details = document.querySelector('details#deposit') as HTMLElement;
    expect(within(details).getByText('Yoyo holds it.')).toBeInTheDocument();
    expect(
      within(details).getByRole('link', { name: 'How the deposit works', hidden: true }),
    ).toHaveAttribute('href', '/lv/how-it-works#deposit');
  });
});
