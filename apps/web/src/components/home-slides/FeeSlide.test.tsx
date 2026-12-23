import { screen, within } from '@testing-library/react';
import type { Locale } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import siteEn from '../../../messages/site/en.json';
import { PUBLIC_FEES } from '@/lib/fees';
import { renderWithIntl } from '@/test/render';
import { FEE_BUYS, FeeSlide } from './FeeSlide';

const MESSAGES = { en, lv, ru } as const;
const slide = () => document.querySelector('[data-home-slide="fee"]') as HTMLElement;

describe('What the fee pays for (price and protection told once)', () => {
  for (const locale of ['en', 'lv', 'ru'] as const satisfies readonly Locale[])
    it(`in ${locale}: the heading asks the question, the fee from the settings is the one big figure`, () => {
      renderWithIntl(<FeeSlide fees={PUBLIC_FEES} />, locale);
      const heading = screen.getByRole('heading', { level: 2 });
      expect(heading).toHaveTextContent(MESSAGES[locale].market.fee.title);
      expect(slide().querySelector('[data-fee-figure]')).toHaveTextContent(
        String(PUBLIC_FEES.servicePercent),
      );
      for (const id of FEE_BUYS) expect(slide()).toHaveTextContent(MESSAGES[locale].trust.promises[id].title);
    });

  it('says each thing the fee pays for as a sentence (title and its line), not a tick list', () => {
    renderWithIntl(<FeeSlide fees={PUBLIC_FEES} />, 'en');
    const rows = within(slide()).getAllByRole('listitem');
    expect(rows).toHaveLength(FEE_BUYS.length);
    expect(rows[0]).toHaveTextContent(en.trust.promises[FEE_BUYS[0]].body);
  });

  it('says who pays the fee, and nothing about who does not (owner: padding), and leads to How it works', () => {
    renderWithIntl(<FeeSlide fees={{ servicePercent: 10, welcomeDays: 0 }} />, 'en');
    expect(slide()).toHaveTextContent(en.market.fee.who.replace('{percent}', '10'));
    expect(slide().textContent).not.toMatch(/pays? nothing|pay no fee/i);
    expect(slide()).not.toHaveTextContent(siteEn.howItWorksPage.lend.fee.welcome.split('{')[0]!.trim());
    expect(within(slide()).getByRole('link', { name: en.market.fee.link })).toHaveAttribute(
      'href',
      '/how-it-works',
    );
  });

  it('with no fee at all says so instead of “0%”', () => {
    renderWithIntl(<FeeSlide fees={{ servicePercent: 0, welcomeDays: 0 }} />, 'en');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(en.market.fee.titleFree);
    expect(slide().querySelector('[data-fee-figure]')).toBeNull();
  });

  it('only promises today’s flow: nothing about refunds, no-shows or a check window', () => {
    renderWithIntl(<FeeSlide fees={PUBLIC_FEES} />, 'en');
    expect(slide().textContent).not.toMatch(/refund|no-show|24|check window/i);
    expect(slide().innerHTML).not.toMatch(/shadow-|gradient/);
  });
});
