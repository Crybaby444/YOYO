import { CANCELLATION_POLICIES, rentRefundPercent } from '@yoyo/domain';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { renderWithIntl } from '@/test/render';
import { CancellationTimeline, cancellationSegments } from './CancellationTimeline';

const c = en.cancellation;
const s = c.segments;

/** The texts each segment shows, in order (name, then what you get back). */
function shown(): [string, string][] {
  const list = screen.getByRole('list', { name: new RegExp(c.title) });
  return within(list)
    .getAllByRole('listitem')
    .map((item) => [
      item.querySelector('[data-when]')!.textContent ?? '',
      item.querySelector('[data-what]')!.textContent ?? '',
    ]);
}

describe('cancellationSegments follow the domain rule', () => {
  it.each(CANCELLATION_POLICIES)(
    '%s: every day before the start falls in a band with the domain’s refund',
    (policy) => {
      const bands = cancellationSegments(policy);
      for (let days = 1; days <= 400; days++) {
        const band = bands.find((b) => days >= b.fromDays && (b.toDays === null || days <= b.toDays));
        expect(band, `${policy} ${days}`).toBeDefined();
        expect(band!.percent, `${policy} ${days}`).toBe(rentRefundPercent(policy, days));
      }
    },
  );

  it('cuts the bands where the domain does', () => {
    expect(cancellationSegments('FLEXIBLE')).toEqual([{ fromDays: 1, toDays: null, percent: 100 }]);
    expect(cancellationSegments('MODERATE')).toEqual([
      { fromDays: 5, toDays: null, percent: 100 },
      { fromDays: 1, toDays: 4, percent: 50 },
    ]);
    expect(cancellationSegments('STRICT')).toEqual([
      { fromDays: 14, toDays: null, percent: 100 },
      { fromDays: 7, toDays: 13, percent: 50 },
      { fromDays: 1, toDays: 6, percent: 0 },
    ]);
  });
});

describe('CancellationTimeline', () => {
  const started: [string, string] = [s.started, s.startedText];

  it('FLEXIBLE: all the rent back until the first day', () => {
    renderWithIntl(<CancellationTimeline policy="FLEXIBLE" />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(`${c.title} · ${c.names.FLEXIBLE}`);
    expect(shown()).toEqual([[s.untilStart, s.refund['100']], started]);
  });

  it('MODERATE: all of it 5 days or more before, half in the last 4 days', () => {
    renderWithIntl(<CancellationTimeline policy="MODERATE" />);
    expect(shown()).toEqual([
      ['5 days or more before the start', s.refund['100']],
      ['The last 4 days before the start', s.refund['50']],
      started,
    ]);
  });

  it('STRICT: all of it 14 days or more before, half from 7 to 13, none in the last 6', () => {
    renderWithIntl(<CancellationTimeline policy="STRICT" />);
    expect(shown()).toEqual([
      ['14 days or more before the start', s.refund['100']],
      ['7–13 days before the start', s.refund['50']],
      ['The last 6 days before the start', s.refund['0']],
      started,
    ]);
    expect(screen.getByText(c.note)).toBeInTheDocument();
  });

  it('speaks Russian with its plural forms', () => {
    renderWithIntl(<CancellationTimeline policy="STRICT" />, 'ru');
    expect(screen.getByText('За 14 дней до начала и раньше')).toBeInTheDocument();
    expect(screen.getByText('Последние 6 дней до начала')).toBeInTheDocument();
  });
});
