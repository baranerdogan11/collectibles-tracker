import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { GlassCard } from './GlassCard';
import { Icon } from './Icon';
import { LockBadge } from './LockBadge';
import styles from './LockedPanel.module.css';

type LockedPanelProps = {
  title: string;
  /** Optional teaser drawn blurred behind the lock. Never put real paid data here. */
  children?: ReactNode;
};

/** A paid section shown as locked: title, Pro badge, blurred placeholder. Never hidden, never broken. */
export function LockedPanel({ title, children }: LockedPanelProps) {
  const t = useTranslations('common');
  return (
    <GlassCard as="section" padding="md">
      <div className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        <LockBadge />
      </div>
      <div className={styles.body}>
        <div className={styles.blur} aria-hidden="true">
          {children ?? <div className={styles.fake} />}
        </div>
        <p className={styles.hint}>
          <Icon name="lock" size={20} />
          {t('pro.lockedHint')}
        </p>
      </div>
    </GlassCard>
  );
}
