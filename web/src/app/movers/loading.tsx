import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import { Skeleton } from '@/components/ui/Skeleton';
import styles from '@/features/movers/MoversView.module.css';

const ROWS = 6;

/** Shown while the movers load: the title, then grey placeholder rows where the two lists will be. */
export default function MoversLoading() {
  const t = useTranslations('movers');
  const common = useTranslations('common');
  return (
    <div className={styles.page} aria-busy="true">
      <header className={styles.header}>
        <h1 className={styles.title}>{t('title')}</h1>
        <p className="visually-hidden" role="status">
          {common('state.loading')}
        </p>
      </header>
      <Skeleton height={52} width={260} />
      <div className={styles.lists}>
        {['up', 'down'].map((list) => (
          <GlassCard key={list} padding="sm">
            {Array.from({ length: ROWS }, (_, i) => (
              <div key={i} className={styles.skeletonRow}>
                <Skeleton height={48} />
              </div>
            ))}
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
