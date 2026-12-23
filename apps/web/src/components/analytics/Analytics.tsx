import Script from 'next/script';
import { CONSENT_COOKIE } from '@/lib/analytics/consent';

/** A GA4 measurement id ("G-…"), or null: nothing else ever reaches the page's script. */
export function validGaId(id: string | undefined): string | null {
  return id && /^G-[A-Z0-9]{4,20}$/.test(id) ? id : null;
}

/**
 * Tells gtag the page's address and the one before without `?…` and `#…`: the links in our emails carry a
 * token there, and gtag would report the whole address. On page changes inside the site too: this
 * wraps the history before gtag.js does, so the new address is set when gtag counts the change.
 */
const CLEAN_ADDRESS =
  'function bare(u){return u.split(/[?#]/)[0]}' +
  'var here,from=bare(document.referrer);' +
  'function tell(){var now=location.origin+location.pathname;if(now===here)return;if(here)from=here;here=now;' +
  "gtag('set',{page_location:here,page_referrer:from})}" +
  "['pushState','replaceState'].forEach(function(m){var was=history[m];" +
  'history[m]=function(){var r=was.apply(this,arguments);tell();return r}});' +
  "addEventListener('popstate',tell);tell();";

/**
 * The gtag bootstrap in Consent Mode v2: everything denied by default (advertising always), analytics
 * granted only if the visitor already agreed (the consent cookie). Must run before gtag.js.
 */
export function analyticsScript(id: string): string {
  return (
    'window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;' +
    `var c=(document.cookie.match(/(?:^|; )${CONSENT_COOKIE}=([^;]*)/)||[])[1];` +
    "gtag('consent','default',{analytics_storage:c==='granted'?'granted':'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});" +
    `(function(){${CLEAN_ADDRESS}})();` +
    `gtag('js',new Date());gtag('config','${id}');`
  );
}

/**
 * Google Analytics 4 (owner decision), only when NEXT_PUBLIC_GA_ID is set; nothing is measured before
 * the visitor agrees in the ConsentBanner. GA4's enhanced measurement counts client-side page changes.
 */
export function Analytics({ gaId }: { gaId: string | undefined }) {
  const id = validGaId(gaId);
  if (!id) return null;
  return (
    <>
      <Script id="ga-consent" strategy="afterInteractive">
        {analyticsScript(id)}
      </Script>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
    </>
  );
}
