'use client';

import { useTranslations } from 'next-intl';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import styles from './ErrorState.module.css';

type ErrorStateProps = {
  title?: string;
  /** Defaults to "We couldn't load this right now." only when the title is the default too. */
  body?: string;
  onRetry?: () => void;
  /** Use 'h1' when this card is the whole page (route error.tsx). */
  titleAs?: 'h1' | 'h2';
};

/** Shown when the API is down or slow: a glass card with "Try again", never a blank page. */
export function ErrorState({ title, body, onRetry, titleAs: Title = 'h2' }: ErrorStateProps) {
  const t = useTranslations('common');
  const text = body ?? (title ? undefined : t('state.errorBody'));
  return (
    <GlassCard padding="lg" className={styles.error} role="alert">
      <Title className={styles.title}>{title ?? t('state.errorTitle')}</Title>
      {text && <p className={styles.body}>{text}</p>}
      {onRetry && (
        <div className={styles.action}>
          <Button onClick={onRetry}>{t('state.retry')}</Button>
        </div>
      )}
    </GlassCard>
  );
}
