import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { OfflineView } from '@/features/settings/OfflineView';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.offline');
  return { title: t('title'), robots: { index: false, follow: false } };
}

// The service worker (public/sw.js) stores this page when it installs and shows it when a page can't load.
export default function OfflinePage() {
  return <OfflineView />;
}
