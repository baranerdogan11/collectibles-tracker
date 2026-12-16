import 'server-only';
import { cookies } from 'next/headers';
import { DEFAULT_PREFS, isCurrency, isLocale, PREF_COOKIES, type Currency, type Locale } from './locales';

// Server only (reads request cookies). In client components import from './locales' instead.
export * from './locales';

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
