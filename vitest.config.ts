import { defineConfig } from 'vitest/config'

// Unit tests only. Playwright specs in testing/e2e are run by `npm run test:e2e`.
export default defineConfig({
  test: {
    include: ['testing/unit/**/*.test.ts'],
    environment: 'node',
    testTimeout: 15000,
  },
})
