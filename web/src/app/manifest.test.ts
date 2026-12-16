import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import { loadMessages } from '@/i18n/messages';

let locale: 'en' | 'tr' = 'en';
vi.mock('next-intl/server', () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) =>
    createTranslator({ locale, messages: await loadMessages(locale), namespace: namespace as never }),
}));

const { default: manifest } = await import('./manifest');

describe('web app manifest', () => {
  it('describes an installable, standalone app in the dark theme colour', async () => {
    locale = 'en';
    const m = await manifest();
    expect(m).toMatchObject({
      name: 'Collectibles Tracker',
      short_name: 'Collectibles',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#0f0c29',
      background_color: '#0f0c29',
      lang: 'en',
    });
    expect(m.description).toBeTruthy();
  });

  it('has 192 and 512 icons plus a maskable one for Android’s round and squircle masks', async () => {
    const { icons = [] } = await manifest();
    const sizes = icons.filter((i) => (i.purpose ?? 'any') === 'any').map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(icons.find((i) => i.purpose === 'maskable')).toMatchObject({ sizes: '512x512', type: 'image/png' });
    for (const icon of icons) expect(icon.src).toMatch(/^\/icons\/.+\.png$/);
  });

  it('uses the Turkish name when the reader chose Türkçe', async () => {
    locale = 'tr';
    expect(await manifest()).toMatchObject({ name: 'Koleksiyon Takip', short_name: 'Koleksiyon', lang: 'tr' });
  });
});
