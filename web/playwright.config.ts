import { defineConfig, devices } from '@playwright/test';

const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  // e2e/api-down/ (an API that fails) and e2e/live/ (the deployed app) have their own configs.
  testIgnore: ['**/api-down/**', '**/live/**'],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    // Lets a machine with a preinstalled Chromium (e.g. a cloud dev box) skip `playwright install`.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    // The fixture-backed mock API (e2e/mock-api.mjs): tests never touch the network or the live API.
    {
      command: 'node e2e/mock-api.mjs',
      url: 'http://localhost:4010/health',
      reuseExistingServer: !process.env.CI,
      timeout: 20_000,
      env: { MOCK_API_PORT: '4010' },
    },
    {
      command: `npx next dev --port ${PORT}`,
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { NEXT_PUBLIC_API_URL: 'http://localhost:4010', NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
