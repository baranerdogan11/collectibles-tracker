import { useTranslations } from 'next-intl';
import { GlassCard } from '../ui/GlassCard';
import styles from './PlaceholderPage.module.css';

/** Stand-in for a screen that a later task builds. Shows the screen's title so navigation can be tested. */
export function PlaceholderPage({ title }: { title: string }) {
  const t = useTranslations('common');
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <GlassCard>
        <p className={styles.note}>{t('placeholder.comingSoon')}</p>
      </GlassCard>
    </div>
  );
}
