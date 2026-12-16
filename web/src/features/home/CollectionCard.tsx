import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import styles from './CollectionCard.module.css';

/**
 * The slot where the reader's own collection will live once sign-in arrives (Feature 6).
 * Only words for now: no buttons or links that would lead nowhere.
 */
export function CollectionCard() {
  const t = useTranslations('home');
  return (
    <GlassCard as="section" padding="lg" aria-labelledby="home-collection-title">
      <h2 id="home-collection-title" className={styles.title}>
        {t('collection.title')}
      </h2>
      <p className={styles.body}>{t('collection.body')}</p>
    </GlassCard>
  );
}
