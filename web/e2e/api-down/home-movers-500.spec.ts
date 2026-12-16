import { expect, test, type Page } from '@playwright/test';

// Runs with playwright.api-down.config.ts: the mock API answers 500 for every /movers request.
// Next.js keeps an empty role="alert" of its own (the route announcer), so look for the card by its text.
const errorCard = (page: Page) => page.getByRole('alert').filter({ hasText: 'Something went wrong' });

test('Home shows its glass error card when /movers answers 500, and search still works', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  const alert = errorCard(page);
  await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByText(/mock API|stack|Error:/)).toHaveCount(0);

  // "Try again" asks the server again (a new request for the page); /movers still fails, so the card comes
  // back rather than a blank page.
  const asksAgain = page.waitForRequest((request) => new URL(request.url()).pathname === '/' && request.method() !== 'OPTIONS');
  await alert.getByRole('button', { name: 'Try again' }).click();
  await asksAgain;
  await expect(errorCard(page).getByRole('button', { name: 'Try again' })).toBeVisible();

  await page.getByRole('link', { name: 'Search cards and sealed products' }).click();
  await expect(page).toHaveURL('/search');
});

test('Movers shows its glass error card too', async ({ page }) => {
  await page.goto('/movers');
  await expect(errorCard(page).getByRole('button', { name: 'Try again' })).toBeVisible();
});
