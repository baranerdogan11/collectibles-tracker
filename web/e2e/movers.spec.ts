import { expect, test, type Page } from '@playwright/test';

// Runs on both projects (phone 390 px and desktop 1280 px) against the fixture mock API (e2e/mock-api.mjs).
// The error card (API down) is covered by src/app/movers/error.test.tsx: the URL can't make /movers fail,
// because bad window/kind values fall back to 7/all before the API is asked.

async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

const risers = (page: Page, name = 'Risers') => page.getByRole('region', { name });
const fallers = (page: Page, name = 'Fallers') => page.getByRole('region', { name });

test('shows 7-day risers and fallers for all items by default', async ({ page }) => {
  await page.goto('/movers');
  await expect(page.getByRole('heading', { level: 1, name: 'Movers' })).toBeVisible();
  await expect(page.getByRole('link', { name: '7 days', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'All', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(risers(page).getByRole('listitem')).toHaveCount(20);
  await expect(fallers(page).getByRole('listitem')).toHaveCount(20);
  const first = risers(page).getByRole('link').first();
  await expect(first).toContainText('TV Reporter');
  await expect(first).toContainText('$325.26');
  await expect(fallers(page).getByRole('link').first()).toContainText('White Kyurem');
  await expectNoSidewaysScroll(page);
});

test('switching to 30 days · Sealed shows sealed movers and each row opens its item on the right variant', async ({
  page,
}) => {
  await page.goto('/movers');
  await page.getByRole('link', { name: '30 days', exact: true }).click();
  await expect(page).toHaveURL('/movers?window=30&kind=all');
  await page.getByRole('link', { name: 'Sealed', exact: true }).click();
  await expect(page).toHaveURL('/movers?window=30&kind=sealed');
  await expect(page.getByRole('link', { name: '30 days', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Sealed', exact: true })).toHaveAttribute('aria-current', 'page');

  const first = risers(page).getByRole('link').first();
  await expect(first).toContainText('Rayquaza V / Noivern V Battle Decks [Set of 2]');
  await expect(fallers(page).getByRole('link').first()).toContainText('Mega Forces Tin [Set of 3]');
  await first.click();
  await expect(page).toHaveURL(
    '/items/pokemon%3Atcgp%3A245731?variant=pokemon%3Atcgp%3A245731%3Anormal',
  );
});

test('bad URL values fall back to 7 days and all items', async ({ page }) => {
  await page.goto('/movers?window=14&kind=boxes');
  await expect(page.getByRole('link', { name: '7 days', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'All', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(risers(page).getByRole('link').first()).toContainText('TV Reporter');
});

test('prices follow the chosen currency', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'ct_currency', value: 'GBP', url: baseURL! }]);
  await page.goto('/movers?window=30&kind=sealed');
  await expect(risers(page).getByRole('link').first()).toContainText('£54.84');
});

test.describe('in Turkish', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([
      { name: 'NEXT_LOCALE', value: 'tr', url: baseURL! },
      { name: 'ct_currency', value: 'TRY', url: baseURL! },
    ]);
  });

  test('shows Turkish text and lira, and long names fit the screen', async ({ page }) => {
    await page.goto('/movers?window=30&kind=sealed');
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    await expect(page.getByRole('heading', { level: 1, name: 'Hareketliler' })).toBeVisible();
    await expect(page.getByRole('link', { name: '30 gün', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: 'Kapalı ürünler', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(risers(page, 'Yükselenler').getByRole('link').first()).toContainText('₺2.401,93');
    await expect(fallers(page, 'Düşenler').getByRole('listitem')).toHaveCount(20);
    await expectNoSidewaysScroll(page);
  });
});
