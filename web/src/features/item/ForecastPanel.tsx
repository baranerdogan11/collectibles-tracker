import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import { LockedPanel } from '@/components/ui/LockedPanel';
import type { Forecast } from '@/lib/api/types';
import styles from './ForecastPanel.module.css';

type ForecastPanelProps = {
  /** Null when the forecast could not be loaded: the rest of the page still shows. */
  forecast: Forecast | null;
  money: (usd: number) => string;
};

/** The 30/90-day price forecast. A locked Pro panel until payments arrive (Feature 8). */
export function ForecastPanel({ forecast, money }: ForecastPanelProps) {
  const t = useTranslations('item.forecast');
  if (forecast?.locked) return <LockedPanel title={t('title')} />;

  return (
    <GlassCard as="section" padding="md" className={styles.card}>
      <h2 className={styles.title}>{t('title')}</h2>
      {!forecast ? (
        <p className={styles.muted}>{t('unavailable')}</p>
      ) : forecast.horizons.length === 0 ? (
        <p className={styles.muted}>{t('notEnoughSignal')}</p>
      ) : (
        <ul className={styles.list}>
          {forecast.horizons.map((h) => (
            <li key={h.horizon} className={styles.horizon}>
              <span className={styles.when}>{t('inDays', { days: h.horizon })}</span>
              {h.status === 'ok' && h.price_p50 !== null ? (
                <>
                  <span className={styles.likely}>{t('likely', { price: money(h.price_p50) })}</span>
                  {h.price_p10 !== null && h.price_p90 !== null && (
                    <span className={styles.muted}>{t('between', { low: money(h.price_p10), high: money(h.price_p90) })}</span>
                  )}
                </>
              ) : (
                <span className={styles.muted}>{t('notEnoughSignal')}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}
