import { Injectable } from '@nestjs/common';
import { RateLimiter, type RateRule } from '../common/rate-limiter';
import { RATE_LIMITS } from '../common/rate-limits';
import type { MailTemplate } from '../mail/mail.provider';
import { MailService } from '../mail/mail.service';

/**
 * The gate in front of emails that anybody can have sent to any address: codes, confirmation links, password
 * resets, email changes.
 */
@Injectable()
export class AccountMailLimit {
  constructor(
    private readonly limiter: RateLimiter,
    private readonly mail: MailService,
  ) {}

  /**
   * Counts such an email for the network address that asks for it. False, and nothing counted, when no more of
   * them go out today; 429 MAIL_DAY_LIMIT when this address had its share. `known`: for a browser that signed
   * in to the account before; `also`: further limits of a day.
   */
  take(
    ip: string,
    template: MailTemplate,
    { known = false, mails = 1, also = [] }: { known?: boolean; mails?: number; also?: RateRule[] } = {},
  ): boolean {
    if (!this.mail.hasRoomFor(template, { known, mails })) return false;
    const scarce = !this.mail.hasRoomFor('deal-event');
    const rules = [...RATE_LIMITS.accountMailDay(ip, scarce), ...also];
    for (let i = 0; i < mails; i++) this.limiter.hitMailDay(rules);
    return true;
  }
}
