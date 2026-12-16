import { useTranslations } from 'next-intl';
import { Icon } from './Icon';
import styles from './LockBadge.module.css';

/** "Pro" with a lock: marks a paid feature. */
export function LockBadge() {
  const t = useTranslations('common');
  return (
    <span className={styles.badge}>
      <Icon name="lock" size={12} />
      {t('pro.badge')}
    </span>
  );
}
