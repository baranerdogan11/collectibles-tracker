import { useTranslations } from 'next-intl';
import type { Movers } from '@/lib/api/types';
import { MoverList } from './MoverList';
import { MoversFilters } from './MoversFilters';
import type { MoversChoice } from './moversParams';
import styles from './MoversView.module.css';

type MoversViewProps = MoversChoice & {
  movers: Movers;
  money: (usd: number) => string;
};

/** The whole Movers screen once the data is in. The page fetches; this only draws, so it is easy to test. */
export function MoversView({ window, kind, movers, money }: MoversViewProps) {
  const t = useTranslations('movers');
  const itemKind = kind === 'all' ? undefined : kind;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t('title')}</h1>
        <p className={styles.summary}>{t('summary', { days: window })}</p>
      </header>
      <MoversFilters window={window} kind={kind} />
      <div className={styles.lists}>
        <MoverList direction="up" movers={movers.risers} money={money} kind={itemKind} />
        <MoverList direction="down" movers={movers.fallers} money={money} kind={itemKind} />
      </div>
    </div>
  );
}
