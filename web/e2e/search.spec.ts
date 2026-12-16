import { expect, test, type Page } from '@playwright/test';

// Compare with the configured viewport, not window.innerWidth (see shell.spec.ts).
async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test.describe('search (en)', () => {
  test('type "charizard", see results, tap the first, land on its item page', async ({ page }) => {
    await page.goto('/search');
    await expect(page.getByRole('heading', { level: 1, name: 'Search' })).toBeVisible();
    await expect(page.getByText('Type at least 2 letters to search.')).toBeVisible();

    await page.getByRole('searchbox', { name: 'Search cards and sealed products' }).fill('charizard');
    const results = page.getByRole('list', { name: 'Search results' });
    const first = results.getByRole('link').first();
    await expect(first).toContainText('Charizard');
    await expect(first).toContainText('Skyridge · 146/144 · Reverse Holofoil');
    await expect(first).toContainText('$2,999.99');
    await expect(page).toHaveURL('/search?q=charizard');
    await expectNoSidewaysScroll(page);

    await first.click();
    await expect(page).toHaveURL(/\/items\/pokemon(%3A|:)tcgp(%3A|:)84186\?variant=/);

    // Back returns to the same words and results.
    await page.goBack();
    await expect(page).toHaveURL('/search?q=charizard');
    await expect(page.getByRole('searchbox')).toHaveValue('charizard');
    await expect(results.getByRole('link').first()).toContainText('Charizard');
  });

  test('search shows error state on 500 with Try again', async ({ page }) => {
    await page.goto('/search?q=error500');
    const alert = page.getByRole('alert').filter({ hasText: 'Search isn’t working right now' });
    await expect(alert).toContainText('Search isn’t working right now');
    await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  test('the nav’s Search link starts a fresh search', async ({ page }) => {
    await page.goto('/search?q=charizard');
    await expect(page.getByRole('list', { name: 'Search results' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL('/search');
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await expect(page.getByText('Type at least 2 letters to search.')).toBeVisible();
  });

  test('after typing, the nav’s Search link still starts a fresh search', async ({ page }) => {
    await page.goto('/search');
    const box = page.getByRole('searchbox');
    await box.fill('charizard');
    await expect(page.getByRole('list', { name: 'Search results' })).toBeVisible();
    await expect(page).toHaveURL('/search?q=charizard');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL('/search');
    await expect(box).toHaveValue('');
  });

  test('no matches says so', async ({ page }) => {
    await page.goto('/search?q=xyz');
    await expect(page.getByRole('heading', { name: 'No matches for “xyz”' })).toBeVisible();
  });
});

test.describe('search (tr)', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([
      { name: 'NEXT_LOCALE', value: 'tr', url: baseURL! },
      { name: 'ct_currency', value: 'TRY', url: baseURL! },
    ]);
  });

  test('Turkish labels, lira prices and nothing wider than the screen', async ({ page }) => {
    await page.goto('/search');
    await expect(page.getByRole('heading', { level: 1, name: 'Ara' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Kart ve kapalı ürün ara' }).fill('charizard');
    const first = page.getByRole('list', { name: 'Arama sonuçları' }).getByRole('link').first();
    await expect(first).toContainText('₺');
    await expectNoSidewaysScroll(page);

    await page.goto('/search?q=xyz');
    await expect(page.getByRole('heading', { name: '“xyz” için sonuç yok' })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});
