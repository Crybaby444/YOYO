import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock';
import { ENV, type Env } from '../config/env';
import { createElement, type ReactElement } from 'react';
import type { Locale, LocalizedText } from '@yoyo/shared';
import { render } from 'react-email';
import { MAIL_PROVIDER, maskEmail, type MailProvider, type MailTemplate } from './mail.provider';
import { ConfirmEmailChange } from './templates/ConfirmEmailChange';
import { DealEvent } from './templates/DealEvent';
import { EmailChangeNotice } from './templates/EmailChangeNotice';
import type { DealRole } from './templates/deal-texts';
import { IdentityDecision } from './templates/IdentityDecision';
import { ListingMoved } from './templates/ListingMoved';
import { ListingRejected } from './templates/ListingRejected';
import { PhoneCode } from './templates/PhoneCode';
import { SignInCode } from './templates/SignInCode';
import { ResetPassword } from './templates/ResetPassword';
import { fill as fillTexts, textsFor, type MailTexts } from './templates/texts';
import { VerifyEmail } from './templates/VerifyEmail';

export interface MailRecipient {
  email: string;
  name: string;
  locale: string;
}

/** Emails a person is waiting for right now (a link, a code); notifications must leave room for them. */
const ACCOUNT_TEMPLATES: ReadonlySet<MailTemplate> = new Set([
  'verify-email',
  'reset-password',
  'phone-code',
  'sign-in-code',
  'confirm-email-change',
  'email-change-notice',
]);

/** Share of the daily budget only account emails may use (plan 8 review: deals must not mute sign-ups). */
const ACCOUNT_RESERVE = 0.2;

/**
 * Share of the budget kept, of the account emails, for people who already are somebody here: password resets,
 * and codes for a browser that signed in to that account before. Links and codes anybody can have sent to any
 * address stop before it. Rounded down, so a very small budget keeps none.
 */
const KNOWN_RESERVE = 0.09;

/** How long shutdown waits for mail that is still being sent. */
const SHUTDOWN_GRACE_MS = 10_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Account emails in the recipient's language. Every send* resolves once the mail is handed over or has
 * failed, and never rejects: a failure is logged (template, masked address, reason, never the link or
 * code), so callers can fire and forget and the user can ask for the email again.
 */
@Injectable()
export class MailService implements OnApplicationShutdown {
  private readonly logger = new Logger('Mail');
  private readonly inFlight = new Set<Promise<void>>();
  /** When each mail of the last 24 hours went out, oldest first (at most MAIL_DAILY_LIMIT). */
  private readonly sentAt: number[] = [];
  private lastBudgetAlertAt = Number.NEGATIVE_INFINITY;

  constructor(
    @Inject(MAIL_PROVIDER) private readonly provider: MailProvider,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Pick<Env, 'MAIL_DAILY_LIMIT'>,
  ) {}

  sendVerifyEmail(user: MailRecipient, link: string): Promise<void> {
    return this.deliver(
      'verify-email',
      user,
      (t) => t.verifyEmail.subject,
      (t, lang) => createElement(VerifyEmail, { t, lang, name: user.name, link }),
    );
  }

  sendPasswordReset(user: MailRecipient, link: string): Promise<void> {
    return this.deliver(
      'reset-password',
      user,
      (t) => t.resetPassword.subject,
      (t, lang) => createElement(ResetPassword, { t, lang, name: user.name, link }),
    );
  }

  /** To the new address (`user.email` is that address here): the link that makes the change. */
  sendConfirmEmailChange(user: MailRecipient, link: string): Promise<void> {
    return this.deliver(
      'confirm-email-change',
      user,
      (t) => t.confirmEmailChange.subject,
      (t, lang) => createElement(ConfirmEmailChange, { t, lang, name: user.name, link }),
    );
  }

  /** To the current address: a change to `newEmail` was asked for; `link` opens Settings → Account. */
  sendEmailChangeNotice(user: MailRecipient, newEmail: string, link: string): Promise<void> {
    return this.deliver(
      'email-change-notice',
      user,
      (t) => t.emailChangeNotice.subject,
      (t, lang) => createElement(EmailChangeNotice, { t, lang, name: user.name, newEmail, link }),
    );
  }

  sendPhoneCode(user: MailRecipient, code: string): Promise<void> {
    return this.deliver(
      'phone-code',
      user,
      (t) => t.phoneCode.subject,
      (t, lang) => createElement(PhoneCode, { t, lang, name: user.name, code }),
    );
  }

  /**
   * Takes one mail of the budget for a 6-digit sign-in code and gives the way to send it, or null when
   * the budget is used up, so the person can be told instead of waiting. `known`: the browser signed in to this
   * account before. The address may have no account yet; the code is in the subject.
   */
  signInCodeSender(
    known: boolean,
  ): ((to: { email: string; locale: string }, code: string) => Promise<void>) | null {
    if (!this.withinBudget('sign-in-code', known)) return null;
    return (to, code) =>
      this.render(
        'sign-in-code',
        { email: to.email, name: '', locale: to.locale },
        (t) => fillTexts(t.signInCode.subject, { code }),
        (t, lang) => createElement(SignInCode, { t, lang, code }),
      );
  }

  /** How many emails of the last 24 hours there may be before one of this kind is refused. */
  ceiling(template: MailTemplate, known = false): number {
    const limit = this.env.MAIL_DAILY_LIMIT;
    if (!ACCOUNT_TEMPLATES.has(template)) return limit - Math.ceil(limit * ACCOUNT_RESERVE);
    return known || template === 'reset-password' ? limit : limit - Math.floor(limit * KNOWN_RESERVE);
  }

  /** Whether a mail of this kind (or `mails` of them) would still go out now. */
  hasRoomFor(template: MailTemplate, { known = false, mails = 1 } = {}): boolean {
    return this.budget().sent + mails <= this.ceiling(template, known);
  }

  /** An administrator moved the listing to `category` (its name in the owner's language comes per text). */
  sendListingMoved(
    user: MailRecipient,
    listing: { title: string; category: LocalizedText; link: string },
  ): Promise<void> {
    return this.deliver(
      'listing-moved',
      user,
      (t) => t.listingMoved.subject,
      (t, lang) =>
        createElement(ListingMoved, {
          t,
          lang,
          name: user.name,
          title: listing.title,
          category: listing.category[lang as Locale] ?? listing.category.en,
          link: listing.link,
        }),
    );
  }

  /** A moderator's identity decision: confirmed (reason null) or refused with the reason; always sent (account mail). */
  sendIdentityDecision(
    user: MailRecipient,
    decision: { reason: string | null; link: string },
  ): Promise<void> {
    return this.deliver(
      decision.reason === null ? 'identity-verified' : 'identity-rejected',
      user,
      (t) => (decision.reason === null ? t.identityVerified.subject : t.identityRejected.subject),
      (t, lang) => createElement(IdentityDecision, { t, lang, name: user.name, ...decision }),
    );
  }

  /** A moderator took the listing down (on a report): the reason, and `link` to edit it. */
  sendListingRejected(
    user: MailRecipient,
    listing: { title: string; reason: string; link: string },
  ): Promise<void> {
    return this.deliver(
      'listing-rejected',
      user,
      (t) => t.listingRejected.subject,
      (t, lang) => createElement(ListingRejected, { t, lang, name: user.name, ...listing }),
    );
  }

  /**
   * A step of a deal or a price offer (plan 8): `deal.<template>.<role>` filled with `values`, a short
   * summary of the deal and a button to `link`. Unknown template and role pairs are a bug (logged).
   */
  sendDealEvent(
    user: MailRecipient,
    mail: {
      template: string;
      role: DealRole;
      values: (locale: string) => Record<string, string>;
      summary: (locale: string) => { item: string; dates: string; total: string | null };
      link: string;
      button: 'button' | 'offerButton' | 'offerAnswerButton' | 'offerBookButton';
    },
  ): Promise<void> {
    const textsOf = (t: MailTexts) => {
      const texts = (
        t.deal as unknown as Record<
          string,
          Record<string, { subject: string; preview: string; heading: string; body: string }>
        >
      )[mail.template]?.[mail.role];
      if (!texts) throw new Error(`no texts for deal email ${mail.template}/${mail.role}`);
      return texts;
    };
    return this.deliver(
      'deal-event',
      user,
      (t) => fillTexts(textsOf(t).subject, mail.values(textsFor(user.locale).locale)),
      (t, lang) =>
        createElement(DealEvent, {
          t,
          lang,
          name: user.name,
          texts: textsOf(t),
          values: mail.values(lang),
          summary: mail.summary(lang),
          button: t.deal.common[mail.button],
          link: mail.link,
        }),
    );
  }

  /** The 24-hour mail budget as it stands (admin → System). */
  budget(): { sent: number; limit: number } {
    const now = this.clock.now().getTime();
    return { sent: this.sentAt.filter((at) => at > now - DAY).length, limit: this.env.MAIL_DAILY_LIMIT };
  }

  /** Resolves when every mail handed over so far has been sent or has failed. */
  async idle(): Promise<void> {
    while (this.inFlight.size > 0) await Promise.all([...this.inFlight]);
  }

  async onApplicationShutdown(): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const grace = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, SHUTDOWN_GRACE_MS);
      timer.unref();
    });
    await Promise.race([this.idle(), grace]);
    clearTimeout(timer);
  }

  private deliver(
    template: MailTemplate,
    user: MailRecipient,
    subject: (t: MailTexts) => string,
    element: (t: MailTexts, lang: string) => ReactElement,
  ): Promise<void> {
    if (!this.withinBudget(template)) return Promise.resolve();
    return this.render(template, user, subject, element);
  }

  /** Renders and hands over a mail that is already counted. */
  private render(
    template: MailTemplate,
    user: MailRecipient,
    subject: (t: MailTexts) => string,
    element: (t: MailTexts, lang: string) => ReactElement,
  ): Promise<void> {
    const task = (async () => {
      try {
        const { locale, t } = textsFor(user.locale);
        const email = element(t, locale);
        const [html, text] = await Promise.all([render(email), render(email, { plainText: true })]);
        await this.provider.send({ template, to: user.email, subject: subject(t), html, text });
      } catch (error) {
        const reason = (error instanceof Error ? error.message : String(error)).replaceAll(
          user.email,
          maskEmail(user.email),
        );
        this.logger.error(`mail ${template} to ${maskEmail(user.email)} failed: ${reason}`);
      }
    })();
    this.inFlight.add(task);
    void task.finally(() => this.inFlight.delete(task));
    return task;
  }

  /**
   * Counts one mail against the global 24-hour budget (MAIL_DAILY_LIMIT, sliding window on the Clock).
   * Notifications (deals, listings) stop at four fifths of it; the last fifth is kept for account emails
   * (confirmation links, password resets, phone codes), the end of that for people known here (`ceiling`).
   * Over it, the mail is skipped and an error is logged at most once an hour. In memory: a restart forgets it.
   */
  private withinBudget(template: MailTemplate, known = false): boolean {
    const now = this.clock.now().getTime();
    while (this.sentAt.length > 0 && this.sentAt[0]! <= now - DAY) this.sentAt.shift();
    if (this.sentAt.length < this.ceiling(template, known)) {
      this.sentAt.push(now);
      return true;
    }
    if (now - this.lastBudgetAlertAt >= HOUR) {
      this.lastBudgetAlertAt = now;
      this.logger.error(
        `daily mail budget of ${this.env.MAIL_DAILY_LIMIT} reached: ${template} and further mail skipped until it refills`,
      );
    }
    return false;
  }
}
