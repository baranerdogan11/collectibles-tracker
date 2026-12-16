import { render, type RenderOptions } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import enCommon from '../../../messages/en/common.json';
import enHome from '../../../messages/en/home.json';
import trCommon from '../../../messages/tr/common.json';
import trHome from '../../../messages/tr/home.json';
import type { Locale } from '@/lib/locales';

const MESSAGES = { en: { common: enCommon, home: enHome }, tr: { common: trCommon, home: trHome } } as const;

/** Test helper: renders inside next-intl with the common and home messages (renderWithIntl has common only). */
export function renderHome(ui: ReactElement, { locale = 'en', ...options }: RenderOptions & { locale?: Locale } = {}) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper, ...options });
}
