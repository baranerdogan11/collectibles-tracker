'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@/components/ui/Icon';
import styles from './SearchBox.module.css';

type SearchBoxProps = { value: string; onChange: (value: string) => void };

/** The search field: a magnifier, the words, and the browser's own clear (×) button. */
export function SearchBox({ value, onChange }: SearchBoxProps) {
  const t = useTranslations('search');
  return (
    <form role="search" className={styles.box} onSubmit={(event) => event.preventDefault()}>
      <Icon name="search" size={20} aria-hidden="true" className={styles.icon} />
      <input
        type="search"
        className={styles.input}
        aria-label={t('box.label')}
        placeholder={t('box.placeholder')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        maxLength={100}
      />
    </form>
  );
}
