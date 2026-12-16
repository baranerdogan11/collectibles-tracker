import { render, type RenderOptions } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import enCommon from '../../messages/en/common.json';
import trCommon from '../../messages/tr/common.json';
import type { Locale } from '@/lib/locales';

const MESSAGES = { en: { common: enCommon }, tr: { common: trCommon } } as const;

/** Renders a component inside next-intl with the common messages, as the app does. `rerender` keeps the provider. */
export function renderWithIntl(ui: ReactElement, { locale = 'en', ...options }: RenderOptions & { locale?: Locale } = {}) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper, ...options });
}
