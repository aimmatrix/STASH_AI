import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    environment: 'node',
    setupFiles: ['test/setup.ts'],
    passWithNoTests: true,
    // Production readiness (R8-21): the same limits on every machine (the 5 s default failed under load; the recorded runs used 60 s).
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
