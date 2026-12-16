import { cookies } from 'next/headers';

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

/** The reader's language and currency, from cookies. Unknown or missing values fall back to en / USD. */
export async function getPrefs(): Promise<{ locale: Locale; currency: Currency }> {
  const jar = await cookies();
  const locale = jar.get(PREF_COOKIES.locale)?.value;
  const currency = jar.get(PREF_COOKIES.currency)?.value;
  return {
    locale: isLocale(locale) ? locale : DEFAULT_PREFS.locale,
    currency: isCurrency(currency) ? currency : DEFAULT_PREFS.currency,
  };
}
