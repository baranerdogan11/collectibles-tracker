import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { ServiceWorkerRegister } from '@/features/settings/ServiceWorkerRegister';
import { getFx } from '@/lib/api/server';
import { MoneyProvider } from '@/lib/money/MoneyProvider';
import { getPrefs } from '@/lib/prefs';
import { THEME_COLOR } from '@/lib/theme';
import '@/styles/globals.css';

// Inter, self-hosted by Next.js at build time (no request to Google from the reader's browser).
const inter = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-inter', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  return { title: { default: t('app.name'), template: `%s · ${t('app.shortName')}` } };
}

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, prefs, fx] = await Promise.all([getLocale(), getPrefs(), getFx()]);
  return (
    <html lang={locale} className={inter.variable}>
      <body>
        <NextIntlClientProvider>
          {/* Prices in client components (useMoney) follow the reader's currency and the day's rates. */}
          <MoneyProvider currency={prefs.currency} fx={fx} locale={prefs.locale}>
            <AppShell>{children}</AppShell>
          </MoneyProvider>
        </NextIntlClientProvider>
        {/* Install-as-app (T9): turns on public/sw.js in production builds. */}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
