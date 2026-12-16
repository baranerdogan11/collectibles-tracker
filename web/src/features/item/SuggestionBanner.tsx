import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import { LockedPanel } from '@/components/ui/LockedPanel';
import type { Reading } from '@/lib/api/types';
import { suggestionKey } from './readingText';
import styles from './SuggestionBanner.module.css';

type SuggestionBannerProps = {
  suggestion: Reading['suggestion'];
  /** The typical price from the reading, used in the advice text. */
  typical: number | null;
  money: (usd: number) => string;
};

/** The verdict banner above the chart ("Good time to offer…"). A locked Pro panel until payments arrive. */
export function SuggestionBanner({ suggestion, typical, money }: SuggestionBannerProps) {
  const t = useTranslations('item.suggestion');
  if ('locked' in suggestion) return <LockedPanel title={t('title')} />;

  const key = suggestionKey(suggestion.suggestion) ?? 'notEnoughData';
  const values = {
    low: suggestion.offer_low !== null ? money(suggestion.offer_low) : '',
    typical: typical !== null ? money(typical) : '',
  };
  // Advice that quotes a price is only shown when that price is known.
  const needs = { goodTimeToOffer: [values.low, values.typical], fairPrice: [values.typical], pullBack: [values.typical] };
  const detailReady = !(key in needs) || needs[key as keyof typeof needs].every(Boolean);

  return (
    <GlassCard as="section" padding="md" className={styles.banner} data-verdict={key} aria-labelledby="suggestion-title">
      <h2 id="suggestion-title" className={styles.label}>
        {t('title')}
      </h2>
      <p className={styles.verdict}>{t(key)}</p>
      {detailReady && <p className={styles.detail}>{t(`${key}Detail`, values)}</p>}
    </GlassCard>
  );
}
