import { SETTING_DEFAULTS } from '@yoyo/shared';

/** What a public page may say about money: the service fee and the renter's first days without it. */
export type PublicFees = {
  /** `fees.servicePercent`: the service fee the RENTER pays on top of the rent, in percent. */
  servicePercent: number;
  /** `fees.welcomeDays`: a new renter's first days without the fee; 0 means none. */
  welcomeDays: number;
};

/**
 * The fee settings as the public pages quote them, read by their setting keys (never typed into a page).
 * There is no public settings endpoint, so these are the settings' values as shipped; an administrator's
 * runtime change shows up in a deal's own quote, not here.
 */
export const PUBLIC_FEES: PublicFees = Object.freeze({
  servicePercent: SETTING_DEFAULTS['fees.servicePercent'],
  welcomeDays: SETTING_DEFAULTS['fees.welcomeDays'],
});

/** The ICU values the texts that quote the fees take: `{percent}` and `{days}`. */
export const feeValues = (fees: PublicFees) => ({ percent: fees.servicePercent, days: fees.welcomeDays });
