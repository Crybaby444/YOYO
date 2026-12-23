import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Each package its own module cache: turbo runs them at once, and on a fresh install every run clears
    // the shared one in the root node_modules, so one could fail on what another was writing (ENOTEMPTY).
    fsModuleCachePath: 'node_modules/.vitest-cache',
    include: ['src/**/*.test.ts'],
  },
});
