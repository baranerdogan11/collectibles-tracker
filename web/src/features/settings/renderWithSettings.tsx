import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import enCommon from '../../../messages/en/common.json';
import enSettings from '../../../messages/en/settings.json';
import trCommon from '../../../messages/tr/common.json';
import trSettings from '../../../messages/tr/settings.json';
import type { Locale } from '@/lib/locales';

const MESSAGES = {
  en: { common: enCommon, settings: enSettings },
  tr: { common: trCommon, settings: trSettings },
} as const;

/** Test helper: renders inside next-intl with the common and settings messages, as the app does. */
export function renderWithSettings(ui: ReactElement, locale: Locale = 'en') {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper });
}
