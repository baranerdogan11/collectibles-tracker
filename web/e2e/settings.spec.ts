import { expect, test, type Page } from '@playwright/test';

async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test.describe('settings', () => {
  test('choosing Türkçe turns the app Turkish at once, and a reload keeps it', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('radio', { name: 'English' })).toBeChecked();

    await page.getByRole('radio', { name: 'Türkçe' }).check();
    const nav = page.getByRole('navigation', { name: 'Ana menü' });
    await expect(nav.getByRole('link', { name: 'Ana sayfa', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Ayarlar' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    await expect(page.getByRole('status').first()).toHaveText('Kaydedildi');
    await expectNoSidewaysScroll(page);

    await page.reload();
    await expect(page.getByRole('radio', { name: 'Türkçe' })).toBeChecked();
    await expect(page.getByRole('heading', { level: 1, name: 'Ayarlar' })).toBeVisible();
  });

  test('choosing GBP shows prices in pounds, and a reload keeps it', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('radio', { name: 'British pound (£)' }).check();
    await expect(page.getByRole('group', { name: 'Currency' }).getByRole('status')).toHaveText('Saved');

    // Home is built in parallel (T8); /dev/api shows a $812 sample price through the shared money formatter.
    await page.goto('/dev/api');
    await expect(page.getByTestId('server-price')).toHaveText('£641.48');
    await expect(page.getByTestId('client-price')).toHaveText('£641.48');

    await page.goto('/settings');
    await page.reload();
    await expect(page.getByRole('radio', { name: 'British pound (£)' })).toBeChecked();
  });

  test('shows the theme note, the about line and an install card, and fits a phone in Turkish', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'tr', url: baseURL! }]);
    await page.goto('/settings');
    await expect(page.getByText('Şimdilik yalnızca koyu tema var.')).toBeVisible();
    await expect(page.getByText(/tcgcsv\.com/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Uygulamayı yükle' })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

test.describe('install as app', () => {
  test('every page links the manifest, which names the app and its icons', async ({ page, request }) => {
    await page.goto('/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();

    const manifest = await (await request.get(href!)).json();
    expect(manifest).toMatchObject({ name: 'Collectibles Tracker', display: 'standalone', theme_color: '#0f0c29' });
    for (const icon of manifest.icons) {
      const res = await request.get(icon.src);
      expect(res.status(), icon.src).toBe(200);
      expect(res.headers()['content-type']).toBe('image/png');
    }
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  });

  test('serves the service worker and the offline page it falls back to', async ({ page, request }) => {
    const sw = await request.get('/sw.js');
    expect(sw.status()).toBe(200);
    expect(sw.headers()['content-type']).toContain('javascript');

    await page.goto('/offline');
    await expect(page.getByRole('heading', { level: 1, name: 'You’re offline' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });
});
