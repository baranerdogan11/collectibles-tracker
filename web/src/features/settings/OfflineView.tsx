'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

/** What the service worker shows when there is no connection. "Try again" reloads the page the reader wanted. */
export function OfflineView() {
  const t = useTranslations('settings.offline');
  return (
    <EmptyState
      titleAs="h1"
      title={t('title')}
      body={t('body')}
      action={<Button onClick={() => window.location.reload()}>{t('retry')}</Button>}
    />
  );
}
