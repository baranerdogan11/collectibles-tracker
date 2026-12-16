import { expect, test, type Page } from '@playwright/test';

// Home against the mock API (fixtures: health.json, movers-7-all.json, fx.json).
// The API-error state is covered by the unit test of src/app/(home)/error.tsx: Home has no
// URL parameter to send "error500" through, and app code carries no test-only switches.

const TEXT = {
  en: {
    title: 'Home',
    date: 'Prices as of Dec 15, 2026',
    risers: 'Top risers',
    fallers: 'Top fallers',
    seeAll: 'See all movers',
    search: 'Search cards and sealed products',
    collection: 'Your collection',
  },
  tr: {
    title: 'Ana sayfa',
    date: '15 Ara 2026 itibarıyla fiyatlar',
    risers: 'En çok yükselenler',
    fallers: 'En çok düşenler',
    seeAll: 'Tüm hareketlileri gör',
    search: 'Kart ve kapalı kutu ürün ara',
    collection: 'Koleksiyonun',
  },
} as const;

// Compare with the configured viewport (see shell.spec.ts for why not window.innerWidth).
async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

for (const locale of ['en', 'tr'] as const) {
  const text = TEXT[locale];

  test.describe(`home (${locale})`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      if (locale === 'tr') await context.addCookies([{ name: 'NEXT_LOCALE', value: 'tr', url: baseURL! }]);
    });

    test('shows the price date, 5 risers, 5 fallers and the collection slot', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1, name: text.title })).toBeVisible();
      await expect(page.getByText(text.date)).toBeVisible();
      await expect(page.getByRole('region', { name: text.risers }).getByRole('listitem')).toHaveCount(5);
      await expect(page.getByRole('region', { name: text.fallers }).getByRole('listitem')).toHaveCount(5);
      const collection = page.getByRole('region', { name: text.collection });
      await expect(collection).toBeVisible();
      await expect(collection.getByRole('button')).toHaveCount(0);
      await expect(collection.getByRole('link')).toHaveCount(0);
      await expectNoSidewaysScroll(page);
    });

    test('a riser opens its item page on the variant that moved', async ({ page }) => {
      await page.goto('/');
      const first = page.getByRole('region', { name: text.risers }).getByRole('link').first();
      await expect(first).toHaveAttribute(
        'href',
        '/items/pokemon%3Atcgp%3A90083?variant=pokemon%3Atcgp%3A90083%3Areverse-holofoil',
      );
    });

    test('"See all movers" and the search entry go to their screens', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('link', { name: text.seeAll }).click();
      await expect(page).toHaveURL('/movers');
      await page.goBack();
      await page.getByRole('link', { name: text.search }).click();
      await expect(page).toHaveURL('/search');
    });
  });
}

test('prices follow the chosen currency', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'ct_currency', value: 'GBP', url: baseURL! }]);
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Top risers' }).getByRole('link').first()).toContainText('£');
});

test('risers and fallers sit side by side on desktop and stack on phones', async ({ page }, testInfo) => {
  await page.goto('/');
  const risers = await page.getByRole('region', { name: 'Top risers' }).boundingBox();
  const fallers = await page.getByRole('region', { name: 'Top fallers' }).boundingBox();
  if (testInfo.project.name === 'desktop') {
    expect(Math.round(fallers!.y)).toBe(Math.round(risers!.y));
  } else {
    expect(fallers!.y).toBeGreaterThan(risers!.y + risers!.height - 1);
  }
});
