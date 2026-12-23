import { defineConfig, devices } from '@playwright/test';

/**
 * Ports of the site and the API under test. CI uses the defaults (3000 / 4000, as in ci.yml's
 * WEB_ORIGIN and NEXT_PUBLIC_API_URL). On a shared machine set E2E_WEB_PORT / E2E_API_PORT (and build
 * the site with NEXT_PUBLIC_API_URL and run with WEB_ORIGIN on the same ports) to run beside others.
 */
const WEB_PORT = Number(process.env['E2E_WEB_PORT'] ?? 3000);
const API_PORT = Number(process.env['E2E_API_PORT'] ?? 4000);

/** The site under test; specs that need an absolute URL (cookies, new contexts) import it. */
export const WEB_URL = `http://localhost:${WEB_PORT}`;
const webUrl = WEB_URL;

/**
 * The site proxy and the API share this secret in e2e, as Vercel and Render do in production. The API
 * trusts 2 hops of X-Forwarded-For only on requests that carry it (the client's own entry stands in for
 * the visitor address Vercel would add), which is how e2e/auth-proxy.spec.ts sees the header arrive.
 */
const E2E_PROXY_SECRET = 'e2e-only-proxy-secret-not-used-anywhere-else';

/** The administrator the e2e API creates on start (ensureAdmin); these values exist only in e2e. */
export const E2E_ADMIN = { email: 'admin.e2e@yoyo.test', password: 'e2e admin passphrase only' };

/** The local stand-in for Nominatim (e2e/support/fake-nominatim.mjs), so no test calls OpenStreetMap. */
const FAKE_NOMINATIM_PORT = Number(process.env['FAKE_NOMINATIM_PORT'] ?? 4599);

/**
 * Every test starts as a visitor who has already answered the language suggestion (a NEXT_LOCALE
 * cookie, which no longer redirects anything: routing.ts). Otherwise the suggestion bar would sit over
 * the bottom of every /lv and /ru page these English browsers open. e2e/language-suggestion.spec.ts
 * starts without it.
 */
const ANSWERED_LANGUAGE = {
  cookies: [
    {
      name: 'NEXT_LOCALE',
      value: 'en',
      domain: 'localhost',
      path: '/',
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: 'Lax' as const,
    },
  ],
  origins: [],
};

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  // One cause can fail a hundred tests, each with its retry and its trace: ten say enough, and the report comes soon.
  maxFailures: process.env['CI'] ? 10 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: webUrl,
    trace: 'retain-on-failure',
    storageState: ANSWERED_LANGUAGE,
  },
  projects: [
    // On Linux without a screen Chromium rounds every letter to whole pixels, so a long word is some pixels wider
    // than on any phone, Mac or Windows. With hinting off the letters have their own width on every system.
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--font-render-hinting=none'] } },
    },
    // The language switch is checked on an iPhone too (WebKit), where it once looked crooked.
    {
      name: 'webkit-iphone',
      use: { ...devices['iPhone 15'] },
      testMatch: /language-(switch|transition|suggestion)\.spec\.ts$/,
    },
  ],
  // e2e runs against the production build (`turbo run e2e` builds first). Never reuse a running
  // server: a stale one would silently test an old build (a busy port fails loudly instead).
  webServer: [
    {
      command: 'node e2e/support/fake-nominatim.mjs',
      url: `http://127.0.0.1:${FAKE_NOMINATIM_PORT}/status`,
      env: { FAKE_NOMINATIM_PORT: String(FAKE_NOMINATIM_PORT) },
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      // The real API (built dist): the screens are tested against it, not against mocks.
      command: 'pnpm --filter @yoyo/api start:prod',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      // Photos on the local disk (apps/api/.uploads), the e2e administrator, and the fake Nominatim.
      env: {
        ...process.env,
        PORT: String(API_PORT),
        PROXY_SECRET: E2E_PROXY_SECRET,
        TRUST_PROXY_HOPS: '2',
        STORAGE: 'local',
        ADMIN_EMAIL: E2E_ADMIN.email,
        ADMIN_PASSWORD: E2E_ADMIN.password,
        NOMINATIM_URL: `http://127.0.0.1:${FAKE_NOMINATIM_PORT}`,
        // Mail goes to the local Mailpit: the production budget (90 a day, for the free SMTP plan) would
        // run out within one full run now that every deal step sends an email.
        MAIL_DAILY_LIMIT: '5000',
        // Every spec registers its own people; with the catalog's the whole run is past the production
        // cap of 100 sign-ups an hour from all addresses together.
        REGISTRATION_HOURLY_CAP: '1000',
        // People registered by the specs lend and rent at once; the identity check has its own tests.
        IDENTITY_REQUIRED: 'false',
        // The people the specs register pay the regular fee their prices expect.
        FEE_WELCOME_DAYS: '0',
        // The one e2e administrator signs in from a fresh browser in many specs (20 an hour in production).
        LOGIN_EMAIL_HOURLY_CAP: '500',
      } as Record<string, string>,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `pnpm exec next start -p ${WEB_PORT}`,
      url: webUrl,
      // Every spec looks at what it has just changed: no catalog page is kept between requests.
      env: { ...process.env, PROXY_SECRET: E2E_PROXY_SECRET, CATALOG_CACHE_SECONDS: '0' } as Record<
        string,
        string
      >,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
