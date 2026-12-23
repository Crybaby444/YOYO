/**
 * Yoyo's promises, in one place. Each id has its texts under `trust.promises.<id>` in
 * messages/<locale>.json (a title and one quiet line) and nowhere else (`one-source.test.ts`).
 *
 * The copy follows TODAY's deal flow (owner, 2026-12-17), not the planned rules. Each promise below names
 * the code that keeps it; change a promise only together with that code.
 */
export const TRUST_PROMISES = [
  /** Paid into `deposit:<booking>` (not to the owner); refunded after the return unless damage is agreed or proven. */
  'deposit',
  /** A request moves no money; `PAY` exists only from ACCEPTED and only after both signatures. */
  'payAfterAccept',
  /** ACCEPT generates the contract; both sign (renter first) before payment. */
  'contract',
  /** `IDENTITY_REQUIRED` (on by default): renting and lending need an identity checked by a moderator. */
  'idChecked',
  /**
   * Listings go live without review (owner, 2026-12-18); `POST /reports` queues a complaint and a moderator
   * closes each one, taking a listing down (`/admin/listings/:id/takedown`) when it breaks the rules.
   */
  'reports',
  /** Disputes (not handed over, not returned, damage) are decided by a Yoyo admin. */
  'disputes',
] as const;

export type TrustPromiseId = (typeof TRUST_PROMISES)[number];

/**
 * The four promises on the home: who you deal
 * with and the help behind them. The contract and the deposit have the protection cards of their own (block 6).
 */
export const HOME_TILES = [
  'idChecked',
  'payAfterAccept',
  'reports',
  'disputes',
] as const satisfies readonly TrustPromiseId[];

/** Where the one quiet line links by default. */
export const TRUST_LINK = '/how-it-works';
