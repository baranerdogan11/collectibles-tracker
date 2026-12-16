import { expect, test } from '@playwright/test';

const MOCK = 'http://localhost:4010';

test.describe('mock API through the app', () => {
  test('the app server reads /health from the mock and formats money in USD by default', async ({ page }) => {
    await page.goto('/dev/api');
    await expect(page.getByTestId('price-date')).toHaveText('2026-12-15');
    await expect(page.getByTestId('server-price')).toHaveText('$812.00');
    await expect(page.getByTestId('client-price')).toHaveText('$812.00');
    // The app shell still wraps the page.
    await expect(page.getByRole('navigation').first()).toBeVisible();
  });

  test('the chosen currency uses the mock’s exchange rates on server and client', async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: 'ct_currency', value: 'TRY', url: baseURL! },
      { name: 'NEXT_LOCALE', value: 'tr', url: baseURL! },
    ]);
    await page.goto('/dev/api');
    await expect(page.getByTestId('server-price')).toHaveText('₺28.095,20');
    await expect(page.getByTestId('client-price')).toHaveText('₺28.095,20');
  });
});

test.describe('mock API answers', () => {
  test('serves fixtures, 404s unknown items and fails on error500', async ({ request }) => {
    const item = await request.get(`${MOCK}/items/${encodeURIComponent('pokemon:tcgp:126048')}`);
    expect(item.status()).toBe(200);
    expect((await item.json()).kind).toBe('sealed');

    expect((await request.get(`${MOCK}/items/nope`)).status()).toBe(404);
    expect((await request.get(`${MOCK}/items/error500`)).status()).toBe(500);
    expect((await request.get(`${MOCK}/search?q=error500`)).status()).toBe(500);

    const history = await (await request.get(`${MOCK}/variants/pokemon:tcgp:126048:normal/history?range=3m`)).json();
    expect(history.prices).toHaveLength(92);

    const movers = await request.get(`${MOCK}/movers?window=30&kind=sealed&limit=5`);
    expect(movers.headers()['access-control-allow-origin']).toBe('*');
    expect((await movers.json()).risers).toHaveLength(5);
    expect((await request.get(`${MOCK}/movers?window=7&limit=0`)).status()).toBe(422);
  });
});
