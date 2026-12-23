import type { FaqGroup, FaqItem } from '@/components/pages/FaqList';
import { feeValues, PUBLIC_FEES, type PublicFees } from './fees';
import { SERVICE_FACTS } from './site';

/**
 * The FAQ by the stage of a deal: each stage and the keys of its
 * questions in messages (`faq.questions`), in the order a renter meets them, the lender questions last.
 * The one grouping of the site: the home and How it works take their subsets from here (`faqGroups(t, [...])`),
 * never a second copy of the questions.
 */
export const FAQ_STAGES = {
  finding: ['who'],
  requests: ['offer', 'cost', 'payNow'],
  handover: ['meet', 'longer'],
  disputes: ['deposit', 'broken', 'notReturned', 'report', 'insurance'],
  account: ['delete', 'data', 'language', 'contact'],
  lenders: ['what', 'price', 'hidden', 'decline', 'paid'],
} as const satisfies Record<string, readonly string[]>;

export type FaqStage = keyof typeof FAQ_STAGES;
export type FaqQuestion = (typeof FAQ_STAGES)[FaqStage][number];

const ALL_STAGES = Object.keys(FAQ_STAGES) as FaqStage[];

/**
 * The part How it works shows: only the owners' questions. The renter's ones repeat the steps
 * and the deposit told above them, so they stay on /faq ("All questions").
 */
export const HOW_IT_WORKS_FAQ = ['lenders'] as const satisfies readonly FaqStage[];

/**
 * Answers that end with the way to the one place their rule is told in full: the link's label
 * is the question's `more` text, kept out of the answer so the FAQPage data holds the answer alone.
 */
export const FAQ_LINKS: Partial<Record<FaqQuestion, string>> = {
  deposit: '/how-it-works#deposit',
};

type Translate = (key: string, values?: Record<string, number>) => string;

/** The values the answers quote: the fee settings and the request deadline, never typed. */
const answerValues = (fees: PublicFees) => ({ ...feeValues(fees), requestHours: SERVICE_FACTS.requestHours });

/** One question with its texts, and its link where it has one. */
function faqItem(t: Translate, key: FaqQuestion, values: Record<string, number>): FaqItem {
  const href = FAQ_LINKS[key];
  return {
    id: key,
    question: t(`questions.${key}.q`),
    answer: t(`questions.${key}.a`, values),
    ...(href ? { link: { label: t(`questions.${key}.more`), href } } : {}),
  };
}

/**
 * The FAQ with its texts, from a translator bound to the `faq` namespace: every stage, or only `stages`
 * (in the order given) for a page that shows a part of it. An answer that quotes the fee settings
 * (`{percent}`, `{days}`) gets them from `fees`; the request deadline (`{requestHours}`) is the booking setting's.
 */
export function faqGroups(
  t: Translate,
  stages: readonly FaqStage[] = ALL_STAGES,
  fees: PublicFees = PUBLIC_FEES,
): FaqGroup[] {
  const values = answerValues(fees);
  return stages.map((stage) => ({
    id: stage,
    title: t(`groups.${stage}.title`),
    items: FAQ_STAGES[stage].map((key: FaqQuestion) => faqItem(t, key, values)),
  }));
}

/**
 * The home's six questions: the ones a first visitor asks, taken from the FAQ's own list
 * (`faqItems`), never a second copy; "All questions" leads to the rest.
 */
export const HOME_QUESTIONS = [
  'deposit',
  'broken',
  'cost',
  'meet',
  'notReturned',
  'who',
] as const satisfies readonly FaqQuestion[];

/**
 * Some questions of the FAQ with their texts, in the order given (from a translator bound to `faq`). An answer
 * that quotes the fee settings gets them from `fees`, as in `faqGroups`, so it reads the same as on /faq.
 */
export function faqItems(
  t: Translate,
  keys: readonly FaqQuestion[],
  fees: PublicFees = PUBLIC_FEES,
): FaqGroup['items'] {
  const values = answerValues(fees);
  return keys.map((key) => faqItem(t, key, values));
}

/** schema.org FAQPage for the same questions (only where they are shown in full). */
export function faqPageJsonLd(groups: FaqGroup[], url: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url,
    mainEntity: groups.flatMap((group) =>
      group.items.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    ),
  };
}
