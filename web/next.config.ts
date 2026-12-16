import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// next-intl reads the locale and messages from src/i18n/request.ts on every request.
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The dev badge sits over the bottom nav bar on phones (and blocks taps in e2e tests).
  devIndicators: false,
};

export default withNextIntl(nextConfig);
