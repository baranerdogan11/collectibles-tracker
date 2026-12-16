import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SettingsView } from '@/features/settings/SettingsView';
import { getPrefs } from '@/lib/prefs';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: t('title') };
}

export default async function SettingsPage() {
  const { locale, currency } = await getPrefs();
  return <SettingsView locale={locale} currency={currency} />;
}
