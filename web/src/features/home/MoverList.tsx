import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import { ItemRow } from '@/components/ui/ItemRow';
import type { MoverRow } from './moverRow';
import styles from './MoverList.module.css';

type MoverListProps = { title: string; rows: MoverRow[] };

/** A glass card with a short ranked list of movers (top risers or top fallers). */
export function MoverList({ title, rows }: MoverListProps) {
  const t = useTranslations('home');
  const titleId = useId();
  return (
    <GlassCard as="section" padding="sm" aria-labelledby={titleId}>
      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <span className={styles.window}>{t('movers.window')}</span>
      </header>
      {rows.length > 0 ? (
        // role="list" keeps list semantics in Safari/VoiceOver, which drops them for unstyled lists.
        <ol className={styles.list} role="list">
          {rows.map(({ key, ...row }) => (
            <li key={key}>
              <ItemRow {...row} />
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>{t('movers.empty')}</p>
      )}
    </GlassCard>
  );
}
