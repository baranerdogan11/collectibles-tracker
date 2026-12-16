import { expect, test, type Page } from '@playwright/test';

// The journey against the LIVE app (playwright.live.config.ts, run by the "Web smoke" workflow).
// Live prices change every night, so this checks the path and the currency, not exact names or prices.

async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test('live journey: home → mover → item → range → search → item → GBP → back shows £', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Main' });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  const risers = page.getByRole('region', { name: 'Top risers' }).getByRole('link');
  await expect(risers.first()).toBeVisible();
  await expectNoSidewaysScroll(page);
  await risers.first().click();
  await expect(page).toHaveURL(/\/items\/[^?]+\?variant=/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(/\$\d/).first()).toBeVisible();

  const tabs = page.getByRole('navigation', { name: 'Time range' });
  await tabs.getByRole('link', { name: '3M', exact: true }).click();
  await expect(page).toHaveURL(/range=3m/);

  await nav.getByRole('link', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search cards and sealed products' }).fill('charizard');
  const first = page.getByRole('list', { name: 'Search results' }).getByRole('link').first();
  await expect(first).toContainText(/charizard/i, { timeout: 15_000 });
  await first.click();
  await expect(page).toHaveURL(/\/items\/[^?]+\?variant=/);
  await expect(page.getByRole('heading', { level: 1, name: /charizard/i })).toBeVisible();
  const itemUrl = page.url();

  await nav.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'British pound (£)' }).check();
  await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(itemUrl);
  // Needs the API's /fx to have rates (the nightly update fills them); without them prices fall back to $.
  await expect(page.getByText(/£\d/).first()).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('live app can be installed: manifest and service worker answer', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href, 'no <link rel="manifest"> on Home').toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest.name).toBeTruthy();
  expect(manifest.icons.length).toBeGreaterThan(0);
  const sw = await request.get('/sw.js');
  expect(sw.status()).toBe(200);
  // The service worker registers in production builds: wait (up to 10 s) until it is installed and active.
  const registered = await page.evaluate(async () => {
    const reg = await Promise.race([
      navigator.serviceWorker.ready.then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 10_000)),
    ]);
    return reg;
  });
  expect(registered).toBe(true);
});
