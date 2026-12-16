import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieJar = new Map<string, string>();

// server-only throws outside a server build; the test runner is neither.
vi.mock('server-only', () => ({}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));

const { getPrefs, PREF_COOKIES } = await import('./prefs');

describe('getPrefs', () => {
  beforeEach(() => cookieJar.clear());

  it('defaults to English and US dollars when there are no cookies', async () => {
    await expect(getPrefs()).resolves.toEqual({ locale: 'en', currency: 'USD' });
  });

  it('reads the saved language and currency', async () => {
    cookieJar.set(PREF_COOKIES.locale, 'tr');
    cookieJar.set(PREF_COOKIES.currency, 'TRY');
    await expect(getPrefs()).resolves.toEqual({ locale: 'tr', currency: 'TRY' });
  });

  it('ignores values the app does not support', async () => {
    cookieJar.set(PREF_COOKIES.locale, 'de');
    cookieJar.set(PREF_COOKIES.currency, 'EUR');
    await expect(getPrefs()).resolves.toEqual({ locale: 'en', currency: 'USD' });
  });

  it('names the cookies the settings screen writes', () => {
    expect(PREF_COOKIES).toEqual({ locale: 'NEXT_LOCALE', currency: 'ct_currency' });
  });
});
