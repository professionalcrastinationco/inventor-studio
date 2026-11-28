import { defineConfig, devices } from '@playwright/test'

// Offline (service worker) test. Runs against the BUILT site on its own port,
// so it can never reuse the dev server on 20030. Command: npm run test:offline
const PORT = 20031

export default defineConfig({
  testDir: './testing/e2e-offline',
  outputDir: './testing/test_results/playwright-offline-artifacts',
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    headless: true,
    // The welcome dialog opens on a first visit. Every spec starts as a returning visitor,
    // except the welcome tests in design.spec, which clear this.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'inventor-studio:welcome-seen', value: '1' }] }] },
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'offline-built-site', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
