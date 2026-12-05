import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: 'node_modules/.cache/portfolio-engine/test-results',
  use: {
    baseURL: 'http://127.0.0.1:4179/portfolio-engine/',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'npm run build:fixture && tsx scripts/serve-fixture.ts',
    url: 'http://127.0.0.1:4179/portfolio-engine/',
    timeout: 120_000,
  },
})
