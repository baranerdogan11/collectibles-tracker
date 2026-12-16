import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// next-intl reads the locale and messages from src/i18n/request.ts on every request.
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The dev badge sits over the bottom nav bar on phones (and blocks taps in e2e tests).
  devIndicators: false,
  env: {
    // A new value per deploy, so browsers install that deploy's service worker (src/features/settings/PwaSetup.tsx).
    // Vercel sets VERCEL_GIT_COMMIT_SHA during builds; elsewhere the build time stands in.
    NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? String(Date.now()),
  },
};

export default withNextIntl(nextConfig);
