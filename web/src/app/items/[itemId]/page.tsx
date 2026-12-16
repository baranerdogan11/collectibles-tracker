import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { ForecastPanel } from '@/features/item/ForecastPanel';
import { ItemHeader } from '@/features/item/ItemHeader';
import { parseRange, pickVariant, readItemId } from '@/features/item/itemParams';
import { PriceChart } from '@/features/item/PriceChart';
import { RangeTabs } from '@/features/item/RangeTabs';
import { ReadingCard } from '@/features/item/ReadingCard';
import { SuggestionBanner } from '@/features/item/SuggestionBanner';
import { VariantPicker } from '@/features/item/VariantPicker';
import { ApiError, getForecast, getHistory, getItem } from '@/lib/api/server';
import { getMoney } from '@/lib/money/getMoney';
import styles from './page.module.css';

type Params = { itemId: string };
type SearchParams = Record<string, string | string[] | undefined>;
type Props = { params: Promise<Params>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getItem(readItemId((await params).itemId)).catch(() => null);
  return item ? { title: item.name } : {};
}

/** Item detail: price, chart with price zones, the free reading, and the locked suggestion and forecast. */
export default async function ItemPage({ params, searchParams }: Props) {
  const [{ itemId: segment }, query] = await Promise.all([params, searchParams]);
  const itemId = readItemId(segment);
  const item = await getItem(itemId); // throws on 500 / timeout → error.tsx
  if (!item) notFound();

  const variant = pickVariant(item.variants, query.variant);
  const range = parseRange(query.range);
  const [money, t] = await Promise.all([getMoney(), getTranslations('item')]);

  if (!variant) {
    return (
      <div className={styles.page}>
        <ItemHeader item={item} variant={null} money={money} />
        <EmptyState title={t('noVariants')} />
      </div>
    );
  }

  const [history, forecast] = await Promise.all([
    getHistory(variant.variant_id, range).catch((error: unknown) => {
      // A variant with no stored prices answers 404: show the page with an empty chart instead of an error.
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
    // The forecast is extra: if it fails, the panel says so and the rest of the page still shows.
    getForecast(variant.variant_id).catch(() => null),
  ]);
  const reading = variant.reading;

  return (
    <div className={styles.page}>
      <ItemHeader item={item} variant={variant} money={money} />
      <VariantPicker itemId={item.item_id} variants={item.variants} activeId={variant.variant_id} range={range} />
      {reading && <SuggestionBanner suggestion={reading.suggestion} typical={reading.typical} money={money} />}
      <GlassCard as="section" padding="md" className={styles.chartCard} aria-labelledby="chart-title">
        <div className={styles.chartHead}>
          <h2 id="chart-title" className={styles.sectionTitle}>
            {t('chart.title')}
          </h2>
          <RangeTabs itemId={item.item_id} variantId={variant.variant_id} range={range} />
        </div>
        {history ? (
          // Zones only when the item has a reading: a new item shows its line alone ("Too new to call").
          <PriceChart history={history} showZones={reading !== null} />
        ) : (
          <p className={styles.muted}>{t('chart.empty')}</p>
        )}
      </GlassCard>
      <ReadingCard reading={reading} money={money} />
      <ForecastPanel forecast={forecast} money={money} />
    </div>
  );
}
