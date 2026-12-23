import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import en from '../../messages/site/en.json';
import lv from '../../messages/site/lv.json';
import ru from '../../messages/site/ru.json';
import { feeValues, PUBLIC_FEES, type PublicFees } from './fees';
import {
  FAQ_LINKS,
  FAQ_STAGES,
  HOME_QUESTIONS,
  faqGroups,
  faqItems,
  faqPageJsonLd,
  type FaqStage,
} from './faq';
import { SERVICE_FACTS } from './site';

type FaqMessages = typeof en.faq;

/** A translator over one language's `faq` namespace, like next-intl's `t` (a missing key throws). */
function translator(faq: FaqMessages) {
  return (key: string) => {
    const value = key
      .split('.')
      .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], faq);
    if (typeof value !== 'string') throw new Error(`missing faq.${key}`);
    return value;
  };
}

const LANGUAGES = { en, lv, ru } as const;

describe('FAQ by the stage of a deal', () => {
  it('runs in the order of a deal, the lender questions last', () => {
    expect(Object.keys(FAQ_STAGES)).toEqual([
      'finding',
      'requests',
      'handover',
      'disputes',
      'account',
      'lenders',
    ]);
  });

  for (const [locale, messages] of Object.entries(LANGUAGES)) {
    it(`puts every question in exactly one stage, none lost and none twice (${locale})`, () => {
      const grouped = Object.values(FAQ_STAGES).flat();
      expect(new Set(grouped).size).toBe(grouped.length);
      expect([...grouped].sort()).toEqual(Object.keys(messages.faq.questions).sort());
    });

    it(`names every stage and fills every question in ${locale}`, () => {
      const groups = faqGroups(translator(messages.faq));
      expect(groups.map((group) => group.id)).toEqual(Object.keys(FAQ_STAGES));
      for (const group of groups) {
        expect(group.title).toBe(messages.faq.groups[group.id as FaqStage].title);
        for (const item of group.items) {
          const text = messages.faq.questions[item.id as keyof FaqMessages['questions']];
          expect(item).toMatchObject({ id: item.id, question: text.q, answer: text.a });
        }
      }
    });
  }

  it('gives a page a subset of stages from the same grouping, not a second copy', () => {
    const only: FaqStage[] = ['disputes', 'lenders'];
    const groups = faqGroups(translator(en.faq), only);
    expect(groups.map((group) => group.id)).toEqual(only);
    expect(groups[0]!.items.map((item) => item.id)).toEqual(FAQ_STAGES.disputes);
  });

  it('describes every question in valid FAQPage data, in the order shown', () => {
    const groups = faqGroups(translator(en.faq));
    const data = faqPageJsonLd(groups, 'https://yoyo.rent/faq');
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('FAQPage');
    expect(data.url).toBe('https://yoyo.rent/faq');
    const shown = groups.flatMap((group) => group.items);
    expect(data.mainEntity).toHaveLength(Object.keys(en.faq.questions).length);
    data.mainEntity.forEach((entry, index) => {
      expect(entry['@type']).toBe('Question');
      expect(entry.name).toBe(shown[index]!.question);
      expect(entry.acceptedAnswer).toEqual({ '@type': 'Answer', text: shown[index]!.answer });
      expect(entry.name.length).toBeGreaterThan(0);
      expect(entry.acceptedAnswer.text.length).toBeGreaterThan(0);
    });
  });
});

describe('the home’s questions', () => {
  it('are six of the FAQ’s own questions, never a second copy', () => {
    expect(HOME_QUESTIONS).toHaveLength(6);
    const all = Object.values(FAQ_STAGES).flat() as string[];
    for (const key of HOME_QUESTIONS) expect(all).toContain(key);
    for (const [locale, messages] of Object.entries(LANGUAGES)) {
      const items = faqItems(translator(messages.faq), HOME_QUESTIONS);
      expect(
        items.map((item) => item.id),
        locale,
      ).toEqual([...HOME_QUESTIONS]);
      for (const item of items) {
        expect(item.question).toBe(messages.faq.questions[item.id as keyof FaqMessages['questions']].q);
        expect(item.answer.trim()).not.toBe('');
      }
    }
  });
});

describe('the home’s cost answer (T-111)', () => {
  /** next-intl's own translator over one language's `faq`, recording every formatting error instead of hiding it. */
  function intl(locale: string, faq: FaqMessages) {
    const errors: string[] = [];
    // Typed loosely: faq.ts takes any key of the namespace as a string.
    const t = createTranslator({
      locale,
      messages: { faq } as Record<string, unknown>,
      namespace: 'faq',
      onError: (error) => errors.push(`${error.code}: ${error.message}`),
    }) as unknown as (key: string, values?: Record<string, number>) => string;
    return { t, errors };
  }

  // Not the shipped values, so a literal number in the code cannot pass by chance.
  const fees: PublicFees = { servicePercent: 13, welcomeDays: 21 };

  for (const [locale, messages] of Object.entries(LANGUAGES)) {
    it(`quotes the fee settings, as the FAQ page does, without a formatting error (${locale})`, () => {
      const { t, errors } = intl(locale, messages.faq);
      const cost = faqItems(t, HOME_QUESTIONS, fees).find((item) => item.id === 'cost')!;
      expect(errors).toEqual([]);
      expect(cost.answer).toContain('13%');
      expect(cost.answer).toContain('21');
      expect(cost.answer).not.toContain('{');
      const onFaqPage = faqGroups(t, undefined, fees)
        .flatMap((group) => group.items)
        .find((item) => item.id === 'cost')!;
      expect(cost.answer).toBe(onFaqPage.answer);
    });

    it(`gives every home answer the FAQ page’s text from the shipped fee settings (${locale})`, () => {
      const { t, errors } = intl(locale, messages.faq);
      const page = new Map(
        faqGroups(t)
          .flatMap((group) => group.items)
          .map((item) => [item.id, item.answer]),
      );
      const home = faqItems(t, HOME_QUESTIONS, PUBLIC_FEES);
      expect(errors).toEqual([]);
      for (const item of home) expect(item.answer, item.id).toBe(page.get(item.id));
      expect(home.find((item) => item.id === 'cost')!.answer).toContain(`${feeValues(PUBLIC_FEES).percent}%`);
    });
  }
});

describe('the FAQ after A-T-121 (one place for each fact)', () => {
  it('has no “few hours? whole days” question: the calendar shows it (owner Q6)', () => {
    for (const messages of Object.values(LANGUAGES))
      expect(messages.faq.questions).not.toHaveProperty('days');
    expect(Object.values(FAQ_STAGES).flat()).not.toContain('days');
  });

  for (const [locale, messages] of Object.entries(LANGUAGES)) {
    it(`quotes the request deadline from the settings, never a typed “24” (${locale})`, () => {
      for (const key of ['offer', 'decline'] as const) {
        expect(messages.faq.questions[key].a, key).toContain('{requestHours');
        expect(messages.faq.questions[key].a, key).not.toMatch(/\b24\b/);
      }
      const errors: string[] = [];
      const t = createTranslator({
        locale,
        messages: { faq: messages.faq } as Record<string, unknown>,
        namespace: 'faq',
        onError: (error) => errors.push(error.message),
      }) as unknown as (key: string, values?: Record<string, number>) => string;
      const items = faqGroups(t).flatMap((group) => group.items);
      expect(errors).toEqual([]);
      for (const key of ['offer', 'decline']) {
        const answer = items.find((item) => item.id === key)!.answer;
        expect(answer).toContain(String(SERVICE_FACTS.requestHours));
        expect(answer).not.toMatch(/[{}]/);
      }
    });

    it(`links the deposit answer to the one place the deposit rules live (${locale})`, () => {
      expect(FAQ_LINKS.deposit).toBe('/how-it-works#deposit');
      const deposit = faqGroups(translator(messages.faq))
        .flatMap((group) => group.items)
        .find((item) => item.id === 'deposit')!;
      expect(deposit.link).toEqual({
        label: messages.faq.questions.deposit.more,
        href: '/how-it-works#deposit',
      });
      // The data for search engines has the answer only, not the link's label.
      const data = faqPageJsonLd([{ id: 'x', title: 'x', items: [deposit] }], 'https://yoyo.rent/faq');
      expect(data.mainEntity[0]!.acceptedAnswer.text).toBe(messages.faq.questions.deposit.a);
    });
  }
});
