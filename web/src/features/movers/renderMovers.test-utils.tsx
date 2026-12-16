import { render, type RenderOptions } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import enCommon from '../../../messages/en/common.json';
import enMovers from '../../../messages/en/movers.json';
import trCommon from '../../../messages/tr/common.json';
import trMovers from '../../../messages/tr/movers.json';
import type { Locale } from '@/lib/locales';

const MESSAGES = {
  en: { common: enCommon, movers: enMovers },
  tr: { common: trCommon, movers: trMovers },
} as const;

/** Test helper: renders inside next-intl with the common and movers messages, as the app does. */
export function renderMovers(ui: ReactElement, { locale = 'en', ...options }: RenderOptions & { locale?: Locale } = {}) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper, ...options });
}
