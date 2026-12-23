import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyticsScript, validGaId } from './Analytics';

describe('Analytics', () => {
  it('runs only with a real GA4 measurement id', () => {
    expect(validGaId('')).toBeNull();
    expect(validGaId('G-ABC123XYZ')).toBe('G-ABC123XYZ');
    expect(validGaId('G-1");alert(1)//')).toBeNull();
  });

  it('starts in Consent Mode with everything denied unless the visitor already agreed', () => {
    const script = analyticsScript('G-ABC123XYZ');
    expect(script).toContain("gtag('consent','default'");
    expect(script).toContain("analytics_storage:c==='granted'?'granted':'denied'");
    expect(script).toContain("ad_storage:'denied'");
    expect(script.indexOf("'consent','default'")).toBeLessThan(script.indexOf("'config'"));
  });

  describe('the page address it reports (T-136)', () => {
    const { pushState, replaceState } = window.history;
    afterEach(() => {
      Object.assign(window.history, { pushState, replaceState });
      vi.restoreAllMocks();
      window.history.replaceState(null, '', '/');
    });

    /** Runs the real script; the result reads what it has handed to gtag so far, in order. */
    function run(): () => unknown[][] {
      const w = window as unknown as { dataLayer?: ArrayLike<unknown>[] };
      delete w.dataLayer;
      new Function(analyticsScript('G-ABC123XYZ'))();
      return () => Array.from(w.dataLayer!, (call) => Array.from(call));
    }
    const reported = (calls: unknown[][]) =>
      calls.filter(([command]) => command === 'set').map(([, fields]) => fields);

    it('is set before the first page view, without the token of an email link, in the address or the referrer', () => {
      window.history.replaceState(null, '', '/lv/reset-password?token=SECRET#x');
      vi.spyOn(document, 'referrer', 'get').mockReturnValue(`${location.origin}/verify-email?token=OTHER`);
      const calls = run();
      expect(reported(calls())[0]).toEqual({
        page_location: `${location.origin}/lv/reset-password`,
        page_referrer: `${location.origin}/verify-email`,
      });
      const commands = calls().map(([command]) => command);
      expect(commands.indexOf('set')).toBeLessThan(commands.indexOf('config'));
      expect(JSON.stringify(calls())).not.toMatch(/SECRET|OTHER|token/);
    });

    it('follows page changes inside the site, by link and by the back button', () => {
      window.history.replaceState(null, '', '/reset-password?token=SECRET');
      const calls = run();
      window.history.pushState(null, '', '/search?q=drill');
      expect(reported(calls()).at(-1)).toEqual({
        page_location: `${location.origin}/search`,
        page_referrer: `${location.origin}/reset-password`,
      });
      replaceState.call(window.history, null, '', '/faq?token=SECRET');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(reported(calls()).at(-1)).toEqual({
        page_location: `${location.origin}/faq`,
        page_referrer: `${location.origin}/search`,
      });
      expect(JSON.stringify(calls())).not.toMatch(/SECRET|token|drill/);
    });
  });
});
