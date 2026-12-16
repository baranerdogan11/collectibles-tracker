import { useTranslations } from 'next-intl';
import styles from './HomeHeader.module.css';

/** The screen title and, when known, the day the prices are from. Also used by error.tsx. */
export function HomeHeader({ priceDate }: { priceDate: string | null }) {
  const t = useTranslations('home');
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{t('title')}</h1>
      {priceDate && <p className={styles.date}>{t('priceDate', { date: priceDate })}</p>}
    </header>
  );
}
