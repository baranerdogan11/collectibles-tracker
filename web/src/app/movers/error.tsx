'use client';

import { useTranslations } from 'next-intl';
import { ErrorState } from '@/components/ui/ErrorState';
import styles from '@/features/movers/MoversView.module.css';

/**
 * Shown when the movers can't be loaded (API down, slow or answering 500): the screen title and a glass card
 * with "Try again", never a blank page or a stack trace. `retry` asks the server for the page again.
 */
export default function MoversError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('movers');
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t('title')}</h1>
      </header>
      <ErrorState body={t('error.body')} onRetry={retry} />
    </div>
  );
}
