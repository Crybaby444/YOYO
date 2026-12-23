import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../test/support/fake-clock';
import { AppError } from './app-error';
import { RateLimiter, type RateRule } from './rate-limiter';
import { RATE_LIMITS } from './rate-limits';

const MINUTE = 60_000;
const IP = '203.0.113.1';

/**
 * The limiter keeps at most 50,000 counters and then forgets the oldest. Whoever may add a counter with every
 * request (a made-up email each time) could push out the count of the day's mail of their own network address
 * and start its 40 again.
 */
describe('the day’s count of account mail (40 per network address) stays in memory', () => {
  function spentDay() {
    const clock = new FakeClock();
    const limiter = new RateLimiter(clock);
    const hit = (rules: RateRule[]): boolean => {
      try {
        limiter.hit(rules);
        return true;
      } catch (error) {
        if (error instanceof AppError && error.status === 429) return false;
        throw error;
      }
    };
    const mail = () => hit(RATE_LIMITS.accountMailDay(IP, false));
    for (let i = 0; i < 40; i++) expect(mail()).toBe(true);
    expect(mail()).toBe(false);
    return { clock, hit, mail };
  }

  it('when 75,000 resets for made-up emails come at once', () => {
    const { hit, mail } = spentDay();
    for (let i = 0; i < 75_000; i++) hit(RATE_LIMITS.forgotPassword(IP, `x${i}@nowhere.test`));
    expect(mail()).toBe(false);
  });

  it('when the address asks for everything that takes an email, hour after hour', () => {
    const { clock, hit, mail } = spentDay();
    let n = 0;
    for (let minute = 0; minute < 3 * 60; minute++) {
      for (let i = 0; i < 500; i++) {
        const email = `x${n++}@nowhere.test`;
        hit(RATE_LIMITS.forgotPassword(IP, email));
        hit(RATE_LIMITS.emailCodeSend(IP, email));
        hit(RATE_LIMITS.login(IP, email));
      }
      clock.advance(MINUTE);
    }
    expect(mail()).toBe(false);
  });
});
