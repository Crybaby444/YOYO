import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import { stubMatchMedia } from '@/test/match-media';
import { renderWithIntl } from '@/test/render';
import { LendCalculator } from './LendCalculator';

const t = en.market.lend;
const month = () => document.querySelector('[data-lend-month]') as HTMLElement;
const year = () => document.querySelector('[data-lend-year]') as HTMLElement;
const status = () => screen.getByRole('status');
const digits = (el: HTMLElement) => el.textContent?.replace(/\D/g, '');
const price = () => screen.getByRole('textbox', { name: t.price });
const calendar = () => screen.getByRole('group', { name: t.days });
/** A day's button, by its full name ("Saturday 6" or "Saturday 6, chosen"). */
const day = (name: RegExp) => within(calendar()).getByRole('button', { name });
const count = () => document.querySelector('[data-lend-count]') as HTMLElement;

afterEach(() => vi.useRealTimers());

describe('LendCalculator (the home’s calculator)', () => {
  it('starts at €30 a day out two weekends: €120 a month, €1,440 a year', () => {
    stubMatchMedia(true);
    renderWithIntl(<LendCalculator />);
    expect(screen.getByRole('heading', { level: 2, name: t.title })).toBeInTheDocument();
    expect(
      within(calendar())
        .getAllByRole('button', { pressed: true })
        .map((b) => b.textContent),
    ).toEqual(['6', '7', '20', '21']);
    expect(count()).toHaveTextContent('4 days a month');
    expect(price()).toHaveValue('30');
    expect(month()).toHaveTextContent('€120');
    expect(year()).toHaveTextContent('€1,440 in a year at this pace');
    expect(status()).toHaveTextContent('€120 in a month, €1,440 in a year at this pace.');
  });

  it.each([
    ['lv', lv, '120 €', '1 440 €'],
    ['ru', ru, '120 €', '1 440 €'],
  ] as const)('writes the amounts the %s way', (locale, m, monthText, yearText) => {
    stubMatchMedia(true);
    renderWithIntl(<LendCalculator />, locale);
    expect(screen.getByRole('textbox', { name: m.market.lend.price })).toHaveValue('30');
    expect(month().textContent?.replace(/\s/g, ' ')).toBe(monthText);
    expect(year().textContent?.replace(/\s/g, ' ')).toContain(yearText);
  });

  it('counts €6 a day out every weekend (8 days tapped) as €48 a month and €576 a year', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    renderWithIntl(<LendCalculator />);
    await user.clear(price());
    await user.type(price(), '6');
    for (const name of [/^Saturday 13$/, /^Sunday 14$/, /^Saturday 27$/, /^Sunday 28$/])
      await user.click(day(name));
    expect(count()).toHaveTextContent('8 days a month');
    expect(price()).toHaveValue('6');
    expect(digits(month())).toBe('48');
    expect(digits(year())).toBe('576');
  });

  it('a typed price recounts, and − and + move it by one', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    renderWithIntl(<LendCalculator />);
    await user.clear(price());
    await user.type(price(), '25');
    expect(digits(month())).toBe('100');
    expect(digits(year())).toBe('1200');
    await user.click(screen.getByRole('button', { name: t.more }));
    expect(price()).toHaveValue('26');
    expect(digits(month())).toBe('104');
    await user.click(screen.getByRole('button', { name: t.less }));
    await user.click(screen.getByRole('button', { name: t.less }));
    expect(price()).toHaveValue('24');
    expect(digits(month())).toBe('96');
  });

  it('a tap turns a day over: its name and state follow, and the result counts the days', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    renderWithIntl(<LendCalculator />);
    const saturday = day(/^Saturday 6, chosen$/);
    expect(saturday).toHaveAttribute('aria-pressed', 'true');
    await user.click(saturday);
    expect(saturday).toHaveAttribute('aria-pressed', 'false');
    expect(saturday).toHaveAccessibleName('Saturday 6');
    expect(count()).toHaveTextContent('3 days a month');
    expect(digits(month())).toBe('90');
    await user.click(day(/^Wednesday 3$/));
    expect(day(/^Wednesday 3, chosen$/)).toHaveAttribute('aria-pressed', 'true');
    expect(digits(month())).toBe('120');
  });

  it('clearing the days leaves €0 and a disabled Clear; a tap starts again', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    renderWithIntl(<LendCalculator />);
    const clear = screen.getByRole('button', { name: t.clear });
    await user.click(clear);
    expect(within(calendar()).queryAllByRole('button', { pressed: true })).toHaveLength(0);
    expect(count()).toHaveTextContent('No days chosen');
    expect(digits(month())).toBe('0');
    expect(clear).toBeDisabled();
    await user.click(day(/^Friday 5$/));
    expect(count()).toHaveTextContent('1 day a month');
    expect(digits(month())).toBe('30');
    expect(clear).toBeEnabled();
  });

  it('by keyboard: the month is one Tab stop, arrows move a day or a week, Space and Enter turn a day over', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    renderWithIntl(<LendCalculator />);
    const tabbable = within(calendar())
      .getAllByRole('button')
      .filter((b) => b.tabIndex === 0);
    // One day of the month and the Clear button.
    expect(tabbable.map((b) => b.textContent)).toEqual(['6', t.clear]);
    tabbable[0]!.focus();
    await user.keyboard('{ArrowRight}');
    expect(day(/^Sunday 7/)).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(day(/^Sunday 14$/)).toHaveFocus();
    await user.keyboard(' ');
    expect(day(/^Sunday 14, chosen$/)).toHaveFocus();
    await user.keyboard('{Home}');
    expect(day(/^Monday 8$/)).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(day(/^Monday 8, chosen$/)).toHaveAttribute('aria-pressed', 'true');
    expect(count()).toHaveTextContent('6 days a month');
    expect(digits(month())).toBe('180');
    // The roving stop follows the focus.
    expect(day(/^Monday 8/).tabIndex).toBe(0);
    expect(day(/^Saturday 6/).tabIndex).toBe(-1);
  });

  it('names every day and the weekdays in each language', () => {
    stubMatchMedia(true);
    renderWithIntl(<LendCalculator />, 'lv');
    const lvDays = screen.getByRole('group', { name: lv.market.lend.days });
    expect(
      within(lvDays).getAllByRole('button', { name: /^(Pirm|Otr|Treš|Ceturt|Piekt|Sest|Svēt)diena, \d+\./ }),
    ).toHaveLength(30);
    expect(within(lvDays).getByRole('button', { name: 'Sestdiena, 6., izvēlēta' })).toBeInTheDocument();
    expect(document.querySelector('[data-lend-count]')).toHaveTextContent('4 dienas mēnesī');
  });

  it('names the days in Russian, with the right plural', () => {
    stubMatchMedia(true);
    renderWithIntl(<LendCalculator />, 'ru');
    const ruDays = screen.getByRole('group', { name: ru.market.lend.days });
    expect(within(ruDays).getByRole('button', { name: 'Суббота, 6, выбран' })).toBeInTheDocument();
    expect(within(ruDays).getByRole('button', { name: 'Понедельник, 1' })).toBeInTheDocument();
    expect(document.querySelector('[data-lend-count]')).toHaveTextContent('4 дня в месяц');
  });

  it('has no row of example things and no named paces: one price field and one month of days', () => {
    stubMatchMedia(true);
    renderWithIntl(<LendCalculator />);
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(within(calendar()).getAllByRole('button', { name: /^\w+day \d+/ })).toHaveLength(30);
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(document.querySelector('[data-lend-weeks]')).toBeNull();
    for (const word of ['Camera', 'Projector', 'Bicycle', 'Drill', 'Tent'])
      expect(screen.queryByText(word)).toBeNull();
  });

  it('fills the last week with the next month’s 1–5: drawn, hidden from screen readers, never chosen or counted', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    renderWithIntl(<LendCalculator />);
    const grid = document.querySelector('[data-lend-month-grid]') as HTMLElement;
    // No empty cell: 30 days and 5 of the next month make five full weeks.
    expect(grid.children).toHaveLength(35);
    for (const cell of grid.children) expect(cell.textContent).not.toBe('');
    const spill = [...grid.querySelectorAll<HTMLElement>('[data-lend-spill]')];
    expect(spill.map((cell) => cell.textContent)).toEqual(['1', '2', '3', '4', '5']);
    expect([...grid.children].slice(-5)).toEqual(spill);
    for (const cell of spill) {
      expect(cell.tagName).toBe('SPAN');
      expect(cell).toHaveAttribute('aria-hidden', 'true');
      expect(cell).not.toHaveAttribute('tabindex');
      expect(cell).not.toHaveAttribute('data-lend-day');
      expect(cell).not.toHaveAttribute('aria-pressed');
      expect(cell.className).toContain('text-ink/60');
      expect(cell.className).not.toMatch(/\bbg-/);
    }
    // Still exactly 30 days to choose, and the month's own 1–5 are the buttons.
    expect(within(calendar()).getAllByRole('button', { name: /^\w+day \d+/ })).toHaveLength(30);
    expect(day(/^Monday 1$/)).toHaveAttribute('data-lend-day', '1');
    // A click on a spill-over day turns nothing over and counts nothing.
    for (const cell of spill) await user.click(cell);
    expect(count()).toHaveTextContent('4 days a month');
    expect(digits(month())).toBe('120');
    expect(day(/^Monday 1$/)).toHaveAttribute('aria-pressed', 'false');
    // The keyboard stops at day 30: End on the last week, then a day on, stays on 30.
    day(/^Monday 29$/).focus();
    await user.keyboard('{End}');
    expect(day(/^Tuesday 30$/)).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(day(/^Tuesday 30$/)).toHaveFocus();
  });

  it('the price field spans its column, as wide as the month; on a phone field and name keep the page’s side padding', () => {
    stubMatchMedia(true);
    renderWithIntl(<LendCalculator />);
    const field = document.querySelector('[data-stepper]') as HTMLElement;
    expect(field.className).toContain('w-full');
    expect(field.className).not.toContain('max-w-80');
    // The stepper and the month sit in the same column with no margin of their own.
    const column = document.querySelector('[data-lend-inputs]') as HTMLElement;
    const stepper = field.parentElement as HTMLElement;
    expect(stepper.parentElement).toBe(column);
    expect(stepper.className).not.toMatch(/\bm[xlr]?-|\bmax-w-/);
    expect(column.contains(document.querySelector('[data-lend-month-grid]'))).toBe(true);
    // The month alone runs to the screen's sides on a phone; from 640px both share the column's edges.
    expect(stepper.className).toContain('px-5 sm:px-0');
    expect(stepper).toContainElement(screen.getByText(t.price));
    // − and + are still the two round 44px buttons at the ends, the price between them.
    const parts = [...field.children];
    expect(parts[0]).toHaveAccessibleName(t.less);
    expect(parts[2]).toHaveAccessibleName(t.more);
    for (const b of [parts[0], parts[2]]) expect(b!.className).toMatch(/\bsize-11\b.*\brounded-full\b/);
    expect(parts[1]!.className).toContain('justify-center');
  });

  it('the running figures are hidden from screen readers; one status says the result once, after a pause', async () => {
    stubMatchMedia(true);
    vi.useFakeTimers();
    renderWithIntl(<LendCalculator />);
    expect(month().closest('[aria-hidden="true"]')).not.toBeNull();
    expect(year().closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getAllByRole('status')).toHaveLength(1);
    act(() => day(/^Saturday 13$/).click());
    act(() => day(/^Sunday 14$/).click());
    act(() => day(/^Saturday 27$/).click());
    // The figure changes at once with reduced motion; the sentence waits until the visitor stops.
    expect(digits(month())).toBe('210');
    expect(status()).toHaveTextContent('€120 in a month');
    act(() => vi.advanceTimersByTime(499));
    expect(status()).toHaveTextContent('€120 in a month');
    act(() => vi.advanceTimersByTime(1));
    expect(status()).toHaveTextContent('€210 in a month, €2,520 in a year at this pace.');
  });

  it('has no slider, and leads to lending: the listing builder (filled) and How lending works (quiet)', () => {
    renderWithIntl(<LendCalculator />);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(document.querySelector('input[type="range"]')).toBeNull();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAccessibleName(t.cta);
    expect(links[0]).toHaveAttribute('href', '/listings/new');
    expect(links[1]).toHaveAccessibleName(t.how);
    expect(links[1]).toHaveAttribute('href', '/how-it-works#lend');
  });

  it('says it is free to list in one lead line, and no more lender text (owner, T-090)', () => {
    for (const [locale, m] of [
      ['en', en],
      ['lv', lv],
      ['ru', ru],
    ] as const) {
      const { unmount } = renderWithIntl(<LendCalculator />, locale);
      const lead = document.querySelector('[data-lend-lead]');
      expect(lead).toHaveTextContent(m.market.lend.lead);
      expect(document.body).not.toHaveTextContent(/whole rent|visa nomas maksa ir|вся аренда ваша/i);
      unmount();
    }
    expect(en.market.lend.lead).toBe('Free to list.');
  });

  it('never calls the example prices average or typical, in any language', () => {
    for (const m of [en, lv, ru])
      expect(JSON.stringify(m.market.lend)).not.toMatch(/average|typical|vidēj|tipisk|средн|типичн/i);
  });
});
