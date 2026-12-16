import type { MetadataRoute } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { THEME_COLOR } from '@/lib/theme';

/**
 * The web app manifest (served at /manifest.webmanifest; Next.js adds the <link> to every page). It tells the
 * browser the app's name, icons and colours, and that it opens in its own window: what makes "Install app" possible.
 * It reads the language cookie, so someone who chose Türkçe installs "Koleksiyon Takip".
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [locale, common, settings] = await Promise.all([
    getLocale(),
    getTranslations('common'),
    getTranslations('settings'),
  ]);
  return {
    id: '/',
    name: common('app.name'),
    short_name: common('app.shortName'),
    description: settings('manifest.description'),
    lang: locale,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      // Android crops icons into circles or squircles; this one keeps the mark inside the safe middle 80%.
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
