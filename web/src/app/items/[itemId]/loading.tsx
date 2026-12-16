import { getTranslations } from 'next-intl/server';
import { GlassCard } from '@/components/ui/GlassCard';
import { Skeleton } from '@/components/ui/Skeleton';
import styles from './loading.module.css';

/** The item page's shape in grey while the API answers. */
export default async function ItemLoading() {
  const t = await getTranslations('common');
  return (
    <div className={styles.page} role="status" aria-label={t('state.loading')}>
      <GlassCard padding="md" className={styles.header}>
        <Skeleton width={96} height={96} />
        <div className={styles.lines}>
          <Skeleton height={28} width="80%" />
          <Skeleton height={16} width="50%" />
          <Skeleton height={32} width="40%" />
        </div>
      </GlassCard>
      <GlassCard padding="md">
        <Skeleton height={240} />
      </GlassCard>
      <GlassCard padding="md" className={styles.lines}>
        <Skeleton height={20} width="40%" />
        <Skeleton height={16} width="70%" />
      </GlassCard>
    </div>
  );
}
