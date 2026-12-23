import { fireEvent, screen, within } from '@testing-library/react';
import { LOCALES, SETTING_DEFAULTS, type Locale } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import siteEn from '../../../messages/site/en.json';
import siteLv from '../../../messages/site/lv.json';
import siteRu from '../../../messages/site/ru.json';
import { TRUST_PROMISES } from '@/components/trust/trust';
import { HowSlide } from '@/components/home-slides/HowSlide';
import { LEND_STEPS, RENT_STEPS } from '@/lib/deal-steps';
import { FAQ_STAGES, HOW_IT_WORKS_FAQ } from '@/lib/faq';
import { SERVICE_FACTS } from '@/lib/site';
import { PUBLIC_FEES } from '@/lib/fees';
import { renderWithIntl } from '@/test/render';
import { HowItWorks } from './HowItWorks';

const base = { en, lv, ru } as const;
const site = { en: siteEn, lv: siteLv, ru: siteRu } as const;
const page = (locale: Locale) => site[locale].howItWorksPage;

/** Numbers no setting holds, so a number on the page can only have come from the `fees` passed in. */
const ODD_FEES = { servicePercent: 7, welcomeDays: 45 };

describe('public fees', () => {
  it('are the fee settings, read by their keys (never typed into the page)', () => {
    expect(PUBLIC_FEES).toEqual({
      servicePercent: SETTING_DEFAULTS['fees.servicePercent'],
      welcomeDays: SETTING_DEFAULTS['fees.welcomeDays'],
    });
  });
});

describe.each(LOCALES)('How it works in %s', (locale) => {
  it('opens with the title, one line and a Renting | Lending switch to the two parts on the page', () => {
    const { container } = renderWithIntl(<HowItWorks fees={PUBLIC_FEES} />, locale);
    const m = page(locale);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(m.title);
    expect(screen.getByText(m.lead)).toBeInTheDocument();

    const sides = screen.getByRole('navigation', { name: m.switchLabel });
    const links = within(sides).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      [m.rent.tab, '#rent'],
      [m.lend.tab, '#lend'],
    ]);
    // Renting is the part being read when the page opens.
    expect(links[0]).toHaveAttribute('aria-current', 'location');
    expect(links[1]).not.toHaveAttribute('aria-current');

    for (const id of ['rent', 'lend']) {
      const part = container.querySelector(`section#${id}`);
      expect(part, id).not.toBeNull();
      expect(within(part as HTMLElement).getByRole('heading', { level: 2 })).toBeInTheDocument();
    }
  });

  it('marks the part chosen on the switch', () => {
    renderWithIntl(<HowItWorks fees={PUBLIC_FEES} />, locale);
    const m = page(locale);
    const sides = screen.getByRole('navigation', { name: m.switchLabel });
    fireEvent.click(within(sides).getByRole('link', { name: m.lend.tab }));
    expect(within(sides).getByRole('link', { name: m.lend.tab })).toHaveAttribute('aria-current', 'location');
    expect(within(sides).getByRole('link', { name: m.rent.tab })).not.toHaveAttribute('aria-current');
  });

  it('Renting: the same four steps as the home (same keys), two facts each, then the deposit', () => {
    const { container } = renderWithIntl(<HowItWorks fees={PUBLIC_FEES} />, locale);
    const rent = within(container.querySelector('section#rent') as HTMLElement);
    const m = page(locale);
    const steps = base[locale].market.steps.rent;

    const list = rent.getByRole('list', { name: m.rent.stepsLabel });
    const items = within(list)
      .getAllByRole('listitem')
      .filter((item) => item.parentElement === list);
    expect(items).toHaveLength(4);
    expect(items.map((item) => within(item).getByRole('heading', { level: 3 }).textContent)).toEqual(
      RENT_STEPS.map((id) => steps[id].title),
    );
    // Two facts under every step.
    for (const item of items) expect(within(item).getAllByRole('listitem')).toHaveLength(2);
    // The payment deadline is the setting's.
    expect(items[1]).toHaveTextContent(String(SERVICE_FACTS.paymentHours));

    // The deposit: what it covers and how a claim works, at an address the FAQ links to.
    const deposit = container.querySelector('section#rent #deposit') as HTMLElement;
    expect(deposit).not.toBeNull();
    expect(within(deposit).getByRole('heading', { name: m.deposit.covers.title })).toBeInTheDocument();
    expect(within(deposit).getByRole('heading', { name: m.deposit.claim.title })).toBeInTheDocument();
    // The promises are not inside Renting any more: they belong to both sides.
    expect(rent.queryByRole('list', { name: base[locale].trust.label })).toBeNull();
  });

  it('Lending: the same four steps as the home, the money from the settings, and Lend an item; no “What protects you”', () => {
    const { container } = renderWithIntl(<HowItWorks fees={ODD_FEES} />, locale);
    const lend = container.querySelector('section#lend') as HTMLElement;
    const m = page(locale);
    const steps = base[locale].market.steps.lend;

    const list = within(lend).getByRole('list', { name: m.lend.stepsLabel });
    const items = within(list)
      .getAllByRole('listitem')
      .filter((item) => item.parentElement === list);
    expect(items.map((item) => within(item).getByRole('heading', { level: 3 }).textContent)).toEqual(
      LEND_STEPS.map((id) => steps[id].title),
    );
    for (const item of items) expect(within(item).getAllByRole('listitem')).toHaveLength(2);

    expect(lend).toHaveTextContent(m.lend.fee.title);
    expect(lend).toHaveTextContent(m.lend.fee.keep);
    // The percent and the free days are the ones passed in: 7 and 45 are in no message.
    expect(lend.textContent).toMatch(/7\s?%/);
    expect(lend.textContent).toContain('45');

    expect(m.lend).not.toHaveProperty('protect');
    expect(within(lend).getByRole('link', { name: m.lend.cta })).toHaveAttribute(
      'href',
      locale === 'en' ? '/listings/new' : `/${locale}/listings/new`,
    );
  });

  it('reads the steps from the very keys the home reads (one text, two places)', () => {
    const home = renderWithIntl(<HowSlide />, locale);
    const homeSteps = [...home.container.querySelectorAll('ol li')].map((item) => item.textContent);
    home.unmount();
    const { container } = renderWithIntl(<HowItWorks fees={PUBLIC_FEES} />, locale);
    const m = page(locale);
    const pageSteps = [m.rent.stepsLabel, m.lend.stepsLabel].flatMap((label) =>
      within(within(container).getByRole('list', { name: label }))
        .getAllByRole('heading', { level: 3 })
        .map((heading) => [heading.textContent, heading.nextElementSibling?.textContent]),
    );
    expect(pageSteps).toHaveLength(8);
    expect(homeSteps).toHaveLength(8);
    pageSteps.forEach(([title, body], at) => {
      expect(homeSteps[at]).toContain(title);
      expect(homeSteps[at]).toContain(body);
    });
  });

  it('then what every deal has (all the promises, for both sides), after both parts', () => {
    const { container } = renderWithIntl(<HowItWorks fees={PUBLIC_FEES} />, locale);
    const promises = container.querySelector('section#promise') as HTMLElement;
    expect(promises).not.toBeNull();
    expect(within(promises).getByRole('heading', { level: 2 })).toHaveTextContent(
      page(locale).promise.heading,
    );
    const list = within(promises).getByRole('list', { name: base[locale].trust.label });
    expect(within(list).getAllByRole('listitem')).toHaveLength(TRUST_PROMISES.length);
    const lend = container.querySelector('section#lend') as HTMLElement;
    expect(lend.compareDocumentPosition(promises) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says nothing about free first days when the setting is off (0)', () => {
    const { container } = renderWithIntl(<HowItWorks fees={{ servicePercent: 7, welcomeDays: 0 }} />, locale);
    const lend = container.querySelector('section#lend') as HTMLElement;
    expect(lend.querySelector('[data-fee-welcome]')).toBeNull();
    expect(lend.textContent).toMatch(/7\s?%/);
  });

  it('ends with the owners’ questions only and the way to all of them; no closing search block', () => {
    renderWithIntl(<HowItWorks fees={ODD_FEES} />, locale);
    const faq = site[locale].faq;
    expect(HOW_IT_WORKS_FAQ).toEqual(['lenders']);
    expect(screen.getByRole('heading', { level: 2, name: page(locale).faq.heading })).toBeInTheDocument();
    for (const key of FAQ_STAGES.lenders) expect(screen.getByText(faq.questions[key].q)).toBeInTheDocument();
    for (const key of FAQ_STAGES.disputes) expect(screen.queryByText(faq.questions[key].q)).toBeNull();
    expect(screen.getByRole('link', { name: page(locale).faq.all })).toHaveAttribute(
      'href',
      locale === 'en' ? '/faq' : `/${locale}/faq`,
    );
    expect(page(locale)).not.toHaveProperty('search');
    expect(screen.queryByRole('link', { name: base[locale].market.hero.find })).toBeNull();
  });

  it('fills in every placeholder and has no missing text', () => {
    const { container } = renderWithIntl(<HowItWorks fees={PUBLIC_FEES} />, locale);
    expect(container.textContent).not.toContain('{');
    expect(container.textContent).not.toMatch(/\b(howItWorksPage|trust|faq|market)\.[a-z]/);
  });
});
