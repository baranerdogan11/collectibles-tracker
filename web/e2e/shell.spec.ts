import { expect, test, type Page } from '@playwright/test';

const SCREENS = [
  { path: '/', en: 'Home', tr: 'Ana sayfa' },
  { path: '/search', en: 'Search', tr: 'Ara' },
  { path: '/movers', en: 'Movers', tr: 'Hareketliler' },
  { path: '/settings', en: 'Settings', tr: 'Ayarlar' },
] as const;

// Compare with the configured viewport, not window.innerWidth: on the phone project Chromium widens
// the layout viewport to fit wide content, so innerWidth grows with the overflow and hides it.
async function expectNoSidewaysScroll(page: Page) {
  const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

for (const locale of ['en', 'tr'] as const) {
  test.describe(`app shell (${locale})`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      if (locale === 'tr') {
        await context.addCookies([{ name: 'NEXT_LOCALE', value: 'tr', url: baseURL! }]);
      }
    });

    test('every nav link reaches its page and is marked active', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const nav = page.getByRole('navigation', { name: locale === 'en' ? 'Main' : 'Ana menü' });
      await expect(nav).toBeVisible();

      for (const screen of SCREENS) {
        const name = screen[locale];
        await nav.getByRole('link', { name, exact: true }).click();
        await expect(page).toHaveURL(screen.path);
        await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
        await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
        await expectNoSidewaysScroll(page);
      }
    });

    test('the ui gallery fits the screen', async ({ page }) => {
      await page.goto('/dev/ui');
      await expect(page.getByRole('heading', { level: 1, name: 'UI parts' })).toBeVisible();
      await expectNoSidewaysScroll(page);
    });
  });
}

test('nav is a bottom bar on phones and a side bar on desktop', async ({ page }, testInfo) => {
  await page.goto('/');
  const box = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
  const viewport = page.viewportSize()!;
  expect(box).not.toBeNull();
  if (testInfo.project.name === 'phone') {
    expect(Math.round(box!.y + box!.height)).toBe(viewport.height);
    expect(Math.round(box!.width)).toBe(viewport.width);
  } else {
    expect(Math.round(box!.x)).toBe(0);
    expect(Math.round(box!.height)).toBe(viewport.height);
    expect(box!.width).toBeLessThan(viewport.width / 3);
  }
});

test('a skip link jumps keyboard users past the nav', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveAttribute('href', '#main');
});
