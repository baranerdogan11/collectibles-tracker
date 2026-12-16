import { expect, test, type Page } from '@playwright/test';

const BOX = '/items/pokemon:tcgp:126048'; // sealed booster box with a full reading (fixture)
const NEW_CARD = '/items/pokemon:tcgp:542657'; // a single with two variants and no reading yet

// Compare with the configured viewport, not window.innerWidth (see shell.spec.ts).
async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

async function useTurkish(page: Page, baseURL: string) {
  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'tr', url: baseURL }]);
}

test('booster box: price, three zones on the chart, the reading and the locked Pro panels', async ({ page }) => {
  await page.goto(BOX);
  await expect(page.getByRole('heading', { level: 1, name: 'Sun & Moon Booster Box' })).toBeVisible();
  await expect(page.getByText('$1,035.58').first()).toBeVisible();
  await expect(page.locator('[data-zone]')).toHaveCount(3);
  await expect(page.locator('[data-typical]')).toHaveCount(1);
  await expect(page.getByText('Near the top of its usual range')).toBeVisible();
  await expect(page.getByText('Steady')).toBeVisible();
  for (const title of ['Suggestion', '30/90-day forecast']) {
    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: title }) });
    await expect(panel.getByText('Pro', { exact: true })).toBeVisible();
  }
  await expect(page).toHaveTitle(/Sun & Moon Booster Box/);
  await expectNoSidewaysScroll(page);
});

test('booster box in Turkish fits the screen', async ({ page, baseURL }) => {
  await useTurkish(page, baseURL!);
  await page.goto(BOX);
  await expect(page.getByText('Olağan aralığının üst kısmına yakın')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Öneri' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '30/90 günlük tahmin' })).toBeVisible();
  await expect(page.getByText('İyi fırsat')).toBeVisible();
  await expect(page.locator('[data-zone]')).toHaveCount(3);
  await expectNoSidewaysScroll(page);
});

test('range tabs change the chart range in the URL', async ({ page }) => {
  await page.goto(BOX);
  const tabs = page.getByRole('navigation', { name: 'Time range' });
  await expect(tabs.getByRole('link', { name: '1Y' })).toHaveAttribute('aria-current', 'page');
  await tabs.getByRole('link', { name: '3M' }).click();
  await expect(page).toHaveURL(/range=3m/);
  await expect(tabs.getByRole('link', { name: '3M' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-zone]')).toHaveCount(3);
  await tabs.getByRole('link', { name: 'All' }).click();
  await expect(page).toHaveURL(/range=all/);
  await expect(tabs.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
});

test('item without reading: chart without zones and “Too new to call”, variant switch', async ({ page }) => {
  await page.goto(NEW_CARD);
  await expect(page.getByRole('heading', { level: 1, name: 'Boxed Order' })).toBeVisible();
  await expect(page.getByText('Too new to call')).toBeVisible();
  await expect(page.locator('.recharts-line-curve')).toHaveCount(1);
  await expect(page.locator('[data-zone]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Suggestion' })).toHaveCount(0);

  const picker = page.getByRole('navigation', { name: 'Version' });
  await expect(picker.getByRole('link', { name: 'Reverse Holofoil' })).toHaveAttribute('aria-current', 'page');
  await picker.getByRole('link', { name: 'Normal' }).click();
  await expect(page).toHaveURL(/variant=pokemon%3Atcgp%3A542657%3Anormal/);
  await expect(picker.getByRole('link', { name: 'Normal' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('$0.12').first()).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('an unknown item shows “not found” with a way to search', async ({ page }) => {
  // The page streams behind loading.tsx, so the HTTP status is already 200 when the API says 404:
  // check what the reader sees instead.
  await page.goto('/items/pokemon:tcgp:does-not-exist');
  await expect(page.getByRole('heading', { level: 1, name: 'We couldn’t find that item' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Search items' })).toHaveAttribute('href', '/search');
});

test('API error shows a glass error card with “Try again”, in Turkish too', async ({ page, baseURL }) => {
  await page.goto('/items/error500');
  await expect(page.getByRole('heading', { level: 1, name: 'We couldn’t load this item' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();

  await useTurkish(page, baseURL!);
  await page.goto('/items/error500');
  await expect(page.getByRole('heading', { level: 1, name: 'Bu ürünü yükleyemedik' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tekrar dene' })).toBeVisible();
  await expectNoSidewaysScroll(page);
});
