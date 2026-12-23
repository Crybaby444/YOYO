/**
 * The home's blocks in their order (owner 2026-12-18: "больше смысла во всём, убрать то, что не имеет
 * смысла"): real things first, then the kinds of things, how a deal goes, the lender's turn, what the fee pays
 * for, what people say, the doubts left (no closing call). Each is a `data-home-slide` id of `app/[locale]/page.tsx`.
 * Blocks with nothing real to show (near, recent, reviews) are left out, never moved.
 */
export const HOME_ORDER = [
  'hero',
  'near',
  'recent',
  'categories',
  'how', // How a deal goes: right after the kinds of things, before the calculator
  'earn',
  'fee',
  'reviews',
  'questions',
] as const;
