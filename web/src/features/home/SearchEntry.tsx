import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Icon } from '@/components/ui/Icon';
import styles from './SearchEntry.module.css';

/**
 * Looks like a search field but is a link to the Search screen, where the real box lives (and takes focus).
 * A link, not an input, so it works even when the API is down and needs no JavaScript.
 */
export function SearchEntry() {
  const t = useTranslations('home');
  return (
    <Link href="/search" className={styles.entry} aria-label={t('search.label')}>
      <Icon name="search" size={20} />
      <span className={styles.placeholder} aria-hidden="true">
        {t('search.placeholder')}
      </span>
    </Link>
  );
}
