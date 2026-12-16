import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { MoversGrid } from '@/features/home/MoversGrid';
import { HomeHeader } from '@/features/home/HomeHeader';
import { SearchEntry } from '@/features/home/SearchEntry';
import styles from './loading.module.css';

const ROWS = [0, 1, 2, 3, 4];

// Shown while Home's data loads: the real title and search entry (they need no data) and
// two glass cards of grey rows the shape of the movers lists.
export default function HomeLoading() {
  const t = useTranslations('common');
  return (
    <div className={styles.page}>
      <HomeHeader priceDate={null} />
      <SearchEntry />
      <p className="visually-hidden" role="status">
        {t('state.loading')}
      </p>
      <MoversGrid busy>
        {[0, 1].map((card) => (
          <GlassCard key={card} padding="md">
            <Skeleton width="45%" height={22} />
            {ROWS.map((row) => (
              <div key={row} className={styles.row}>
                <Skeleton width={48} height={48} />
                <Skeleton height={18} />
              </div>
            ))}
          </GlassCard>
        ))}
      </MoversGrid>
    </div>
  );
}
