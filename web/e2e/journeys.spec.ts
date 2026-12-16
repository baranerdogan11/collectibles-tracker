import { expect, test, type Page } from '@playwright/test';

// The whole app as a reader uses it, on a phone (390 px) and a desktop, in English and Turkish:
// Home → a mover → its item page → change the chart range → Search → an item → Settings (GBP)
// → back to the item, which now shows pounds. Runs against the fixture mock API (e2e/mock-api.mjs).

const TEXT = {
  en: {
    nav: 'Main',
    search: 'Search',
    settings: 'Settings',
    risers: 'Top risers',
    rangeLabel: 'Time range',
    range3m: '3M',
    searchBox: 'Search cards and sealed products',
    results: 'Search results',
    gbp: 'British pound (£)',
    saved: 'Saved',
    moverPrice: '$325.26',
    resultPrice: '$2,999.99',
  },
  tr: {
    nav: 'Ana menü',
    search: 'Ara',
    settings: 'Ayarlar',
    risers: 'En çok yükselenler',
    rangeLabel: 'Zaman aralığı',
    range3m: '3A',
    searchBox: 'Kart ve kapalı ürün ara',
    results: 'Arama sonuçları',
    gbp: 'İngiliz sterlini (£)',
    saved: 'Kaydedildi',
    moverPrice: '$325,26',
    resultPrice: '$2.999,99',
  },
} as const;

// Compare with the configured viewport, not window.innerWidth (see shell.spec.ts).
async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

for (const locale of ['en', 'tr'] as const) {
  const text = TEXT[locale];

  test(`journey (${locale}): home → mover → item → range → search → item → GBP → back shows £`, async ({
    page,
    context,
    baseURL,
  }) => {
    if (locale === 'tr') await context.addCookies([{ name: 'NEXT_LOCALE', value: 'tr', url: baseURL! }]);
    const nav = page.getByRole('navigation', { name: text.nav });

    // Home → the top riser opens its item page, on the variant that moved.
    await page.goto('/');
    await expectNoSidewaysScroll(page);
    await page.getByRole('region', { name: text.risers }).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/items\/pokemon(%3A|:)tcgp(%3A|:)90083\?variant=.*reverse-holofoil/);
    await expect(page.getByRole('heading', { level: 1, name: 'TV Reporter' })).toBeVisible();
    await expect(page.getByText(text.moverPrice).first()).toBeVisible();
    await expectNoSidewaysScroll(page);

    // Change the chart range.
    const tabs = page.getByRole('navigation', { name: text.rangeLabel });
    await tabs.getByRole('link', { name: text.range3m, exact: true }).click();
    await expect(page).toHaveURL(/range=3m/);
    await expect(tabs.getByRole('link', { name: text.range3m, exact: true })).toHaveAttribute('aria-current', 'page');

    // Search → an item.
    await nav.getByRole('link', { name: text.search, exact: true }).click();
    await expect(page).toHaveURL('/search');
    await page.getByRole('searchbox', { name: text.searchBox }).fill('charizard');
    const first = page.getByRole('list', { name: text.results }).getByRole('link').first();
    await expect(first).toContainText(text.resultPrice);
    await first.click();
    await expect(page).toHaveURL(/\/items\/pokemon(%3A|:)tcgp(%3A|:)84186\?variant=/);
    await expect(page.getByRole('heading', { level: 1, name: 'Charizard' })).toBeVisible();
    const itemUrl = page.url();

    // Settings → pounds.
    await nav.getByRole('link', { name: text.settings, exact: true }).click();
    await expect(page).toHaveURL('/settings');
    await page.getByRole('radio', { name: text.gbp }).check();
    await expect(page.getByRole('radio', { name: text.gbp })).toBeChecked();
    await expect(page.getByText(text.saved, { exact: true }).first()).toBeVisible();

    // Back to the item: the browser's own Back button, so a stale copy kept by the router would show here.
    await page.goBack();
    await expect(page).toHaveURL(itemUrl);
    await expect(page.getByRole('heading', { level: 1, name: 'Charizard' })).toBeVisible();
    await expect(page.getByText(/£/).first()).toBeVisible();
    await expect(page.getByText(text.resultPrice)).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });
}
