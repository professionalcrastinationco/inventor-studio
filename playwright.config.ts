import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './testing/e2e',
  outputDir: './testing/test_results/playwright-artifacts',
  reporter: [['list'], ['html', { outputFolder: './testing/test_results/playwright-report', open: 'never' }]],
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:20030',
    headless: true,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--mute-audio'] },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:20030',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
