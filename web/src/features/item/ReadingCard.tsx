import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import type { Reading } from '@/lib/api/types';
import { positionKey } from './readingText';
import styles from './ReadingCard.module.css';

type ReadingCardProps = {
  /** Null when the item is too new (or too cheap) to read. */
  reading: Reading | null;
  money: (usd: number) => string;
};

/** The free plain reading under the chart: the trend and where today's price sits in its usual range. */
export function ReadingCard({ reading, money }: ReadingCardProps) {
  const t = useTranslations('item.reading');
  const where = reading ? positionKey(reading.position) : null;
  const trend = reading?.trend ?? 'unknown';

  return (
    <GlassCard as="section" padding="md" className={styles.card}>
      <h2 className={styles.title}>{t('title')}</h2>
      <p className={styles.trend} data-trend={trend}>
        {t(`trend.${trend}`)}
      </p>
      {where && <p className={styles.position}>{t(`position.${where}`)}</p>}
      {reading && reading.usual_low !== null && reading.usual_high !== null && (
        <p className={styles.detail}>{t('usualRange', { low: money(reading.usual_low), high: money(reading.usual_high) })}</p>
      )}
      {reading && reading.typical !== null && <p className={styles.detail}>{t('typical', { price: money(reading.typical) })}</p>}
      {!reading && <p className={styles.detail}>{t('tooNew')}</p>}
    </GlassCard>
  );
}
