'use client';

import { createContext, useCallback, useContext, type ReactNode } from 'react';
import type { Fx } from '@/lib/api/types';
import { DEFAULT_PREFS, type Currency, type Locale } from '@/lib/locales';
import { formatMoney } from './formatMoney';

type MoneySettings = { currency: Currency; fx: Fx | null; locale: Locale };

const MoneyContext = createContext<MoneySettings>({ ...DEFAULT_PREFS, fx: null });

/** Hands the reader's currency, language and the day's rates to client components (the root layout sets it). */
export function MoneyProvider({ currency, fx, locale, children }: MoneySettings & { children: ReactNode }) {
  return <MoneyContext.Provider value={{ currency, fx, locale }}>{children}</MoneyContext.Provider>;
}

/** In a client component: `const money = useMoney(); money(812)` → "£641.48". Server components use getMoney(). */
export function useMoney(): (usd: number) => string {
  const { currency, fx, locale } = useContext(MoneyContext);
  return useCallback((usd: number) => formatMoney(usd, currency, fx, locale), [currency, fx, locale]);
}
