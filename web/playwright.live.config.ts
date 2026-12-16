import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Runs e2e/live/ against a deployed app: LIVE_URL=https://<app>.vercel.app npx playwright test -c playwright.live.config.ts
// No mock API and no local server: this is the real app reading the real API.
const LIVE_URL = process.env.LIVE_URL;
if (!LIVE_URL) throw new Error('Set LIVE_URL to the app address, e.g. https://collectibles-tracker-app.vercel.app');

export default defineConfig({
  ...base,
  testDir: './e2e/live',
  testIgnore: [],
  retries: 1,
  timeout: 60_000,
  use: { ...base.use, baseURL: LIVE_URL },
  webServer: undefined,
});
