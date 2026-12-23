import type { RateRule } from './rate-limiter';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Every attempt limit of the API in one place (plan 3, Global Constraints). */
export const RATE_LIMITS = {
  /** 10 registrations a minute per client address, and `hourlyCap` an hour from all addresses together. */
  register: (ip: string, hourlyCap: number): RateRule[] => [
    { key: `register:ip:${ip}`, limit: 10, windowMs: MINUTE },
    { key: 'register:global', limit: hourlyCap, windowMs: HOUR },
  ],
  /**
   * 5 a minute per address and email, 30 a minute per address across all emails (password spraying),
   * and `emailHourlyCap` (20 unless LOGIN_EMAIL_HOURLY_CAP says otherwise) an hour per email from any
   * address: an address can change, the email cannot.
   */
  login: (ip: string, email: string, emailHourlyCap = 20): RateRule[] => [
    { key: `login:ip-email:${ip}|${email}`, limit: 5, windowMs: MINUTE },
    { key: `login:ip:${ip}`, limit: 30, windowMs: MINUTE },
    { key: `login:email:${email}`, limit: emailHourlyCap, windowMs: HOUR },
  ],
  /**
   * Instead of the per-email hour bucket, for a browser that shows a valid device cookie of this
   * account: 5 a minute per device. An attacker filling the per-email bucket cannot lock the owner out.
   */
  loginFromDevice: (ip: string, email: string, deviceId: string): RateRule[] => [
    { key: `login:ip-email:${ip}|${email}`, limit: 5, windowMs: MINUTE },
    { key: `login:device:${deviceId}`, limit: 5, windowMs: MINUTE },
  ],
  /**
   * 3 an hour per address and email, and 5 an hour per email from any address. 20 an hour per network address
   * across all emails, as for codes: each made-up email is a counter in memory, and enough of them would push
   * out the address's count of the day (accountMailDay).
   */
  forgotPassword: (ip: string, email: string): RateRule[] => [
    { key: `forgot-password:ip-hour:${ip}`, limit: 20, windowMs: HOUR },
    { key: `forgot-password:ip-email:${ip}|${email}`, limit: 3, windowMs: HOUR },
    { key: `forgot-password:email:${email}`, limit: 5, windowMs: HOUR },
  ],
  /**
   * Checks of a signed-in user's current password (change password, delete account) are guesses like
   * logins: the same 5 a minute and 20 an hour, shared by both endpoints.
   */
  passwordCheck: (userId: string): RateRule[] => [
    { key: `password-check:user:${userId}`, limit: 5, windowMs: MINUTE },
    { key: `password-check:user-hour:${userId}`, limit: 20, windowMs: HOUR },
  ],
  /**
   * Session renewals: 20 a minute per account, all its browsers together. A browser renews every 15
   * minutes: once, or a few times in a row when many tabs wake up together (fetch-with-refresh.ts). Renewals of
   * one account wait for each other in the database, and many at once make everybody else wait too.
   */
  refresh: (userId: string): RateRule[] => [{ key: `refresh:user:${userId}`, limit: 20, windowMs: MINUTE }],
  /** Guessing a two-step code while setting it up or turning it off: 10 tries per 15 minutes. */
  twoFactorCode: (userId: string): RateRule[] => [
    { key: `two-factor:user:${userId}`, limit: 10, windowMs: 15 * MINUTE },
  ],
  /** One phone code a minute per user. */
  phoneCode: (userId: string): RateRule[] => [
    { key: `phone-code:user:${userId}`, limit: 1, windowMs: MINUTE },
  ],
  /** At most 5 confirmation emails per account a day, the one sent at registration included. */
  verificationMail: (userId: string): RateRule[] => [
    { key: `verification-mail:user-day:${userId}`, limit: 5, windowMs: 24 * HOUR },
  ],
  /** Links to a new address, first ones and resends together: 5 a day per account (they reach strangers). */
  emailChange: (userId: string): RateRule[] => [
    { key: `email-change:user-day:${userId}`, limit: 5, windowMs: 24 * HOUR },
  ],
  /** A resend is also held to one a minute. */
  emailChangeResend: (userId: string): RateRule[] => [
    { key: `email-change-resend:user:${userId}`, limit: 1, windowMs: MINUTE },
    { key: `email-change:user-day:${userId}`, limit: 5, windowMs: 24 * HOUR },
  ],
  /**
   * Sign-in codes by email: one a minute and 5 an hour per address, and 20 an hour per network address
   * across all emails. The same for addresses with and without an account.
   */
  emailCodeSend: (ip: string, email: string): RateRule[] => [
    { key: `email-code:email-minute:${email}`, limit: 1, windowMs: MINUTE },
    { key: `email-code:email-hour:${email}`, limit: 5, windowMs: HOUR },
    { key: `email-code:ip-hour:${ip}`, limit: 20, windowMs: HOUR },
  ],
  /**
   * The same for a browser with a valid device cookie of the account, counted apart per account (not per cookie:
   * whoever signs in often has many), so strangers asking for codes do not use up the person's own.
   */
  emailCodeSendFromDevice: (userId: string): RateRule[] => [
    { key: `email-code:device-minute:${userId}`, limit: 1, windowMs: MINUTE },
    { key: `email-code:device-hour:${userId}`, limit: 5, windowMs: HOUR },
  ],
  /**
   * Emails that anybody can have sent to any address (AccountMailLimit): 40 a day together per network address,
   * under half of the day's mail. `scarce`: deals and price offers have used up their four fifths of it; of the
   * rest, kept for these emails, one address gets 5, so that it cannot take both.
   */
  accountMailDay: (ip: string, scarce: boolean): RateRule[] => [
    { key: `account-mail:ip-day:${ip}`, limit: 40, windowMs: 24 * HOUR },
    ...(scarce ? [{ key: `account-mail:ip-scarce:${ip}`, limit: 5, windowMs: 24 * HOUR }] : []),
  ],
  /** 10 password resets a day per email, from any address. Over it: 429 MAIL_DAY_LIMIT. */
  forgotPasswordDay: (email: string): RateRule[] => [
    { key: `forgot-password:email-day:${email}`, limit: 10, windowMs: 24 * HOUR },
  ],
  /** Code guesses: 30 a 15 minutes per network address across all emails (each code also dies after 5). */
  emailCodeVerify: (ip: string): RateRule[] => [
    { key: `email-code-verify:ip:${ip}`, limit: 30, windowMs: 15 * MINUTE },
  ],
  /** 30 new listings an hour per user: drafts are cheap, but not free. */
  createListing: (userId: string): RateRule[] => [
    { key: `create-listing:user:${userId}`, limit: 30, windowMs: HOUR },
  ],
  /** 60 photo uploads an hour per user (each one is decoded and re-encoded on the server). */
  photoUpload: (userId: string): RateRule[] => [
    { key: `photo-upload:user:${userId}`, limit: 60, windowMs: HOUR },
  ],
  /** 30 address searches (search and reverse together) a minute per user. */
  geo: (userId: string): RateRule[] => [{ key: `geo:user:${userId}`, limit: 30, windowMs: MINUTE }],
  /** One confirmation email a minute per user. */
  resendVerification: (userId: string): RateRule[] => [
    { key: `resend-verification:user:${userId}`, limit: 1, windowMs: MINUTE },
  ],
  /** 20 card tokens an hour per user (the payment form makes one per payment). */
  cardToken: (userId: string): RateRule[] => [
    { key: `card-token:user:${userId}`, limit: 20, windowMs: HOUR },
  ],
  /** 10 top-ups and 10 payouts an hour per user. */
  walletMove: (userId: string, kind: 'top-up' | 'payout'): RateRule[] => [
    { key: `wallet-${kind}:user:${userId}`, limit: 10, windowMs: HOUR },
  ],
  /** 20 booking requests an hour and 30 a day per renter (each one emails an owner). */
  bookingRequest: (userId: string): RateRule[] => [
    { key: `booking-request:user:${userId}`, limit: 20, windowMs: HOUR },
    { key: `booking-request:user-day:${userId}`, limit: 30, windowMs: 24 * HOUR },
  ],
  /** 120 search suggestions a minute per address (a search box asks as people type). */
  suggest: (ip: string): RateRule[] => [{ key: `suggest:ip:${ip}`, limit: 120, windowMs: MINUTE }],
  /** 120 favourite changes a minute per user. */
  favorite: (userId: string): RateRule[] => [
    { key: `favorite:user:${userId}`, limit: 120, windowMs: MINUTE },
  ],
  dataExport: (userId: string): RateRule[] => [
    { key: `export:user:${userId}`, limit: 5, windowMs: 60 * MINUTE },
  ],
  review: (userId: string): RateRule[] => [{ key: `review:user:${userId}`, limit: 20, windowMs: MINUTE }],
  /** 30 chat messages a minute and 500 a day per user. */
  chatMessage: (userId: string): RateRule[] => [
    { key: `chat-message:user:${userId}`, limit: 30, windowMs: MINUTE },
    { key: `chat-message:user-day:${userId}`, limit: 500, windowMs: 24 * HOUR },
  ],
  /** 30 new conversations an hour per user. */
  chatOpen: (userId: string): RateRule[] => [{ key: `chat-open:user:${userId}`, limit: 30, windowMs: HOUR }],
  /** 240 page views a minute per address (the site's own counter). */
  analytics: (ip: string): RateRule[] => [{ key: `analytics:ip:${ip}`, limit: 240, windowMs: MINUTE }],
  /** 20 complaints a day per person. */
  report: (userId: string): RateRule[] => [{ key: `report:user:${userId}`, limit: 20, windowMs: 24 * HOUR }],
  /** 20 price offers a day per renter. */
  offer: (userId: string): RateRule[] => [{ key: `offer:user:${userId}`, limit: 20, windowMs: 24 * HOUR }],
};
