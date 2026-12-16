'use client';

import { useTranslations } from 'next-intl';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import styles from './ErrorState.module.css';

type ErrorStateProps = { title?: string; onRetry?: () => void };

/** Shown when the API is down or slow: a glass card with "Try again", never a blank page. */
export function ErrorState({ title, onRetry }: ErrorStateProps) {
  const t = useTranslations('common');
  return (
    <GlassCard padding="lg" className={styles.empty} role="alert">
      <h2 className={styles.title}>{title ?? t('state.errorTitle')}</h2>
      <p className={styles.body}>{t('state.errorBody')}</p>
      {onRetry && (
        <div className={styles.action}>
          <Button onClick={onRetry}>{t('state.retry')}</Button>
        </div>
      )}
    </GlassCard>
  );
}
