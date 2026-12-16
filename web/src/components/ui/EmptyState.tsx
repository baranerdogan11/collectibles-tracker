import type { ReactNode } from 'react';
import { GlassCard } from './GlassCard';
import styles from './EmptyState.module.css';

type EmptyStateProps = { title: string; body?: string; action?: ReactNode };

/** Shown when a list has nothing in it. */
export function EmptyState({ title, body, action }: EmptyStateProps) {
  return (
    <GlassCard padding="lg" className={styles.empty}>
      <h2 className={styles.title}>{title}</h2>
      {body && <p className={styles.body}>{body}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </GlassCard>
  );
}
