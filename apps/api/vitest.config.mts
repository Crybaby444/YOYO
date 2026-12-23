import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { testDatabaseUrl } from './test/test-db.mjs';

export default defineConfig({
  plugins: [
    // SWC keeps decorator metadata, which Nest dependency injection relies on.
    swc.vite({ module: { type: 'es6' } }),
  ],
  test: {
    // Its own module cache (see packages/shared/vitest.config.ts).
    fsModuleCachePath: 'node_modules/.vitest-cache',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    globalSetup: ['test/global-setup.mts'],
    // Tests share one database, so files run one after another.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
      WEB_ORIGIN: 'http://localhost:3000',
      // Test-only key; production gets a generated one from Render (render.yaml).
      JWT_SECRET: 'test-only-jwt-secret-0123456789abcdef',
      // The people the tests register pay the fee their money checks expect (fees.e2e turns the free days on).
      FEE_WELCOME_DAYS: '0',
    },
  },
});
