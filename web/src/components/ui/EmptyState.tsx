import type { ReactNode } from 'react';
import { GlassCard } from './GlassCard';
import styles from './EmptyState.module.css';

type EmptyStateProps = {
  title: string;
  body?: string;
  action?: ReactNode;
  /** Use 'h1' when this card is the whole page (e.g. not-found), 'h3' inside a section that has its own h2. */
  titleAs?: 'h1' | 'h2' | 'h3';
};

/** Shown when a list has nothing in it. */
export function EmptyState({ title, body, action, titleAs: Title = 'h2' }: EmptyStateProps) {
  return (
    <GlassCard padding="lg" className={styles.empty}>
      <Title className={styles.title}>{title}</Title>
      {body && <p className={styles.body}>{body}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </GlassCard>
  );
}
