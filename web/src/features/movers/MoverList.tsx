import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { ItemRow } from '@/components/ui/ItemRow';
import type { Kind, Mover } from '@/lib/api/types';
import { itemHref } from './moversParams';
import styles from './MoverList.module.css';

/** The screen shows at most this many rows per list (the API is asked for the same number). */
export const MOVERS_PER_LIST = 20;

type MoverListProps = {
  direction: 'up' | 'down';
  movers: Mover[];
  /** Turns a US dollar price into the reader's currency (getMoney on the server). */
  money: (usd: number) => string;
  /** The kind filter, when one is chosen: picks the right placeholder for a missing image. */
  kind?: Kind;
};

/** One list: Risers or Fallers, each row opening its item page on the variant that moved. */
export function MoverList({ direction, movers, money, kind }: MoverListProps) {
  const t = useTranslations('movers');
  const headingId = useId();
  const title = t(direction === 'up' ? 'lists.risers' : 'lists.fallers');

  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <h2 id={headingId} className={styles.heading}>
        {title}
      </h2>
      {movers.length === 0 ? (
        <EmptyState
          titleAs="h3"
          title={t(direction === 'up' ? 'empty.risersTitle' : 'empty.fallersTitle')}
          body={t('empty.body')}
        />
      ) : (
        <GlassCard padding="sm">
          <ul className={styles.list}>
            {movers.slice(0, MOVERS_PER_LIST).map((mover) => (
              <li key={mover.variant_id}>
                <ItemRow
                  href={itemHref(mover)}
                  imageUrl={mover.image_url}
                  kind={kind}
                  name={mover.name}
                  subtitle={[mover.set_name, mover.variant].filter(Boolean).join(' · ')}
                  price={money(mover.market)}
                  change={mover.change}
                />
              </li>
            ))}
          </ul>
        </GlassCard>
      )}
    </section>
  );
}
