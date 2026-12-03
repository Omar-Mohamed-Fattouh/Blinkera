import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.BLINKERA_E2E_BASE_URL ?? 'http://127.0.0.1:3000';

/**
 * Browser smokes for Blinkera.
 * Public routes always run when a server is up.
 * Auth-gated discovery flow runs only when BLINKERA_E2E_BUYER_EMAIL/PASSWORD are set.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ]
});
