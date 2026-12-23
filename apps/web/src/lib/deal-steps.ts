import { SERVICE_FACTS } from './site';

/**
 * How a deal goes, in today's flow (`packages/domain/src/booking/transitions.ts`; deal logic frozen), told once
 *: the texts live under `market.steps.rent.<id>` and `market.steps.lend.<id>` (a title and one
 * line of substance), and the home (`HowSlide`), How it works and the listing's "How to rent" all read them
 * through `dealSteps`, never a second copy.
 *
 * Renting: request (nothing charged; the owner answers within the request deadline) → sign (renter first) and
 * pay within the payment deadline → handover (the rent reaches the owner's Yoyo wallet) → return and the
 * owner's check (the deposit comes back).
 */
export const RENT_STEPS = ['request', 'pay', 'handover', 'return'] as const;

/** Lending: list (live on publish) → answer requests → hand it over → check it after the return. */
export const LEND_STEPS = ['list', 'answer', 'handover', 'return'] as const;

export type DealSide = 'rent' | 'lend';

/** The deadlines the steps quote, from the booking settings (`SERVICE_FACTS`), never typed. */
export const STEP_HOURS = {
  requestHours: SERVICE_FACTS.requestHours,
  paymentHours: SERVICE_FACTS.paymentHours,
  checkHours: SERVICE_FACTS.checkHours,
} as const;

type Translate = (key: string, values?: Record<string, number>) => string;

/** One side's steps with their texts, from a translator bound to the `market` namespace. */
export function dealSteps(t: Translate, side: DealSide) {
  const ids = side === 'rent' ? RENT_STEPS : LEND_STEPS;
  return ids.map((id) => ({
    id,
    title: t(`steps.${side}.${id}.title`),
    body: t(`steps.${side}.${id}.body`, STEP_HOURS),
  }));
}
