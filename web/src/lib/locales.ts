// Safe to import anywhere (browser too). lib/prefs.ts re-exports all of this and adds the
// server-only cookie reader; client components import from here.

export type Locale = 'en' | 'tr';
export type Currency = 'USD' | 'GBP' | 'TRY';

export const LOCALES: readonly Locale[] = ['en', 'tr'];
export const CURRENCIES: readonly Currency[] = ['USD', 'GBP', 'TRY'];

/** Cookie names. The settings screen (T9) writes them; every request reads them. */
export const PREF_COOKIES = { locale: 'NEXT_LOCALE', currency: 'ct_currency' } as const;

export const DEFAULT_PREFS: { locale: Locale; currency: Currency } = { locale: 'en', currency: 'USD' };

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

export function isCurrency(value: unknown): value is Currency {
  return CURRENCIES.includes(value as Currency);
}
