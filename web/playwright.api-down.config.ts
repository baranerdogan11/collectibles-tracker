import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// The app with an API whose /movers answers 500: the real failure Home's error card is for.
// Home has no URL parameter that could carry "error500", and app code carries no test switches, so this
// run starts its own mock (MOCK_API_FAIL) on another port and its own app server pointed at it.
// The ports differ from the main run's, so the two can't share a cached answer.
const PORT = 3100;
const MOCK_PORT = 4110;

export default defineConfig({
  ...base,
  testDir: './e2e/api-down',
  testIgnore: [],
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: [
    {
      command: 'node e2e/mock-api.mjs',
      url: `http://localhost:${MOCK_PORT}/health`,
      reuseExistingServer: false,
      timeout: 20_000,
      env: { MOCK_API_PORT: String(MOCK_PORT), MOCK_API_FAIL: '/movers' },
    },
    {
      command: `npx next dev --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { NEXT_PUBLIC_API_URL: `http://localhost:${MOCK_PORT}`, NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
