import { render, type RenderOptions } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import enCommon from '../../../messages/en/common.json';
import enItem from '../../../messages/en/item.json';
import trCommon from '../../../messages/tr/common.json';
import trItem from '../../../messages/tr/item.json';
import type { Fx } from '@/lib/api/types';
import type { Currency, Locale } from '@/lib/locales';
import { formatMoney } from '@/lib/money/formatMoney';
import { MoneyProvider } from '@/lib/money/MoneyProvider';

// Test helper for the item screen: like src/test/renderWithIntl, plus the item messages and money settings.

const MESSAGES = { en: { common: enCommon, item: enItem }, tr: { common: trCommon, item: trItem } } as const;

type Options = RenderOptions & { locale?: Locale; currency?: Currency; fx?: Fx | null };

export function renderItem(ui: ReactElement, { locale = 'en', currency = 'USD', fx = null, ...options }: Options = {}) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        <MoneyProvider currency={currency} fx={fx} locale={locale}>
          {children}
        </MoneyProvider>
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper, ...options });
}

/** The money function a server page would get from getMoney(), for components that take it as a prop. */
export function moneyFor(locale: Locale = 'en', currency: Currency = 'USD', fx: Fx | null = null) {
  return (usd: number) => formatMoney(usd, currency, fx, locale);
}
