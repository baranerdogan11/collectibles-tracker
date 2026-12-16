import 'server-only';
import { cache } from 'react';
import { getFx } from '@/lib/api/server';
import { getPrefs } from '@/lib/prefs';
import { formatMoney } from './formatMoney';

/**
 * In a server component: `const money = await getMoney(); money(812)` → "£641.48".
 * Reads the reader's currency and language and the day's rates once per request.
 */
export const getMoney = cache(async (): Promise<(usd: number) => string> => {
  const [{ currency, locale }, fx] = await Promise.all([getPrefs(), getFx()]);
  return (usd: number) => formatMoney(usd, currency, fx, locale);
});
