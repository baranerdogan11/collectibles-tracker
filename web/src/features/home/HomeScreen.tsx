import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { CollectionCard } from './CollectionCard';
import { HomeHeader } from './HomeHeader';
import { MoverList } from './MoverList';
import { MoversGrid } from './MoversGrid';
import type { MoverRow } from './moverRow';
import { SearchEntry } from './SearchEntry';
import styles from './HomeScreen.module.css';

type HomeScreenProps = {
  /** The day of the live prices, already formatted for the reader; null hides the line. */
  priceDate: string | null;
  risers: MoverRow[];
  fallers: MoverRow[];
};

/** The market home: price date, search, this week's top movers and the collection slot. Data comes from page.tsx. */
export function HomeScreen({ priceDate, risers, fallers }: HomeScreenProps) {
  const t = useTranslations('home');
  return (
    <div className={styles.page}>
      <HomeHeader priceDate={priceDate} />
      <SearchEntry />
      <MoversGrid>
        <MoverList title={t('movers.risersTitle')} rows={risers} />
        <MoverList title={t('movers.fallersTitle')} rows={fallers} />
      </MoversGrid>
      <div className={styles.seeAll}>
        <Button href="/movers" variant="ghost">
          {t('movers.seeAll')}
        </Button>
      </div>
      <CollectionCard />
    </div>
  );
}

