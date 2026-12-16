import type { Fx } from '@/lib/api/types';
import { EMPTY_VALUE } from '@/lib/format';
import type { Currency, Locale } from '@/lib/locales';

const formats = new Map<string, Intl.NumberFormat>();

function moneyFormat(locale: Locale, currency: Currency, display: 'narrowSymbol' | 'code'): Intl.NumberFormat {
  const key = `${locale}|${currency}|${display}`;
  let fmt = formats.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: display });
    formats.set(key, fmt);
  }
  return fmt;
}

/** How many of `currency` one US dollar buys, or null when the rates don't say (or say nonsense). */
function rateFor(currency: Currency, fx: Fx | null): number | null {
  if (currency === 'USD') return 1;
  const rate = fx?.rates?.[currency];
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * A US-dollar price in the reader's currency and language: 812 → "$812.00", "£641.48" or "₺28.095,20".
 *
 * When the day's rate for the chosen currency is missing, the price stays in US dollars and says so with
 * the code instead of a symbol ("USD 812.00"), so nobody mistakes dollars for pounds or lira.
 * A missing or broken price shows "—".
 */
export function formatMoney(usd: number, currency: Currency, fx: Fx | null, locale: Locale): string {
  if (typeof usd !== 'number' || !Number.isFinite(usd)) return EMPTY_VALUE;
  const rate = rateFor(currency, fx);
  if (rate === null) return moneyFormat(locale, 'USD', 'code').format(usd);
  return moneyFormat(locale, currency, 'narrowSymbol').format(usd * rate);
}
