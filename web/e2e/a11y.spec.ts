import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Accessibility pass with axe on all five screens, phone and desktop, English and Turkish.
// Rule: zero "serious" or "critical" findings against WCAG 2.1 A/AA. Smaller findings are printed, not failed.
// Colour contrast on glass is checked by contrast.spec.ts (axe can't see through backdrop-filter blur).

const SCREENS = [
  { name: 'Home', path: '/' },
  { name: 'Search with results', path: '/search?q=charizard', ready: (page: Page) => page.getByRole('link', { name: /Charizard/ }).first() },
  { name: 'Item detail', path: '/items/pokemon:tcgp:126048', ready: (page: Page) => page.locator('[data-zone]').first() },
  { name: 'Movers', path: '/movers', ready: (page: Page) => page.getByRole('listitem').first() },
  { name: 'Settings', path: '/settings' },
] as const;

for (const locale of ['en', 'tr'] as const) {
  for (const screen of SCREENS) {
    test(`${screen.name} (${locale}) has no serious accessibility issues`, async ({ page, context, baseURL }) => {
      if (locale === 'tr') await context.addCookies([{ name: 'NEXT_LOCALE', value: 'tr', url: baseURL! }]);
      await page.goto(screen.path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      if ('ready' in screen) await expect(screen.ready(page)).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .disableRules(['color-contrast'])
        .analyze();
      expect(results.passes.length, 'axe checked nothing').toBeGreaterThan(0);
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      const minor = results.violations.filter((v) => !blocking.includes(v));
      if (minor.length) console.log(`${screen.name} (${locale}) minor:`, minor.map((v) => v.id).join(', '));
      expect(
        blocking.map((v) => ({ rule: v.id, impact: v.impact, help: v.help, where: v.nodes.map((n) => n.target.join(' ')) })),
      ).toEqual([]);
    });
  }
}
