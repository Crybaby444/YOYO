import { defineConfig, devices } from '@playwright/test';

/**
 * The site while its API is away: its own config, because the site has to be built against the stand-in
 * (`NEXT_PUBLIC_API_URL=http://localhost:4132`), which the main run's site is not. Needs a real API on
 * STAND_IN_TARGET (default 4133, WEB_ORIGIN=http://localhost:3132) for the wake-up and recovery tests. Run from
 * apps/web:
 *
 *   NEXT_PUBLIC_API_URL=http://localhost:4132 pnpm build
 *   pnpm exec playwright test -c e2e/support/playwright.api-away.config.ts
 */
const WEB_PORT = 3132;

export default defineConfig({
  testDir: '..',
  testMatch: 'api-away.outage.ts',
  workers: 1,
  reporter: 'list',
  timeout: 90_000,
  use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${WEB_PORT}` },
  webServer: [
    {
      command: 'node stand-in-api.mjs',
      url: 'http://localhost:4134/log',
      reuseExistingServer: false,
    },
    {
      // What an earlier run or a person left in the data cache would open the pages without the API.
      command: `rm -rf .next/cache/fetch-cache && pnpm exec next start -p ${WEB_PORT}`,
      cwd: '../..',
      url: `http://localhost:${WEB_PORT}/icon.svg`,
      // No page data is kept, so every test meets the API as it is now.
      env: {
        ...process.env,
        NEXT_PUBLIC_API_URL: 'http://localhost:4132',
        CATALOG_CACHE_SECONDS: '0',
      } as Record<string, string>,
      reuseExistingServer: false,
    },
  ],
});
