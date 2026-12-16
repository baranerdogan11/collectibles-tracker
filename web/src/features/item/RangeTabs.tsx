import { useTranslations } from 'next-intl';
import { SegmentedLinks } from '@/components/ui/SegmentedLinks';
import type { HistoryRange } from '@/lib/api/types';
import { itemHref, RANGES } from './itemParams';

type RangeTabsProps = { itemId: string; variantId: string; range: HistoryRange };

const LABELS = { '3m': 'range3m', '1y': 'range1y', all: 'rangeAll' } as const;

/** 3M · 1Y · All above the chart. The choice lives in the URL as ?range=. */
export function RangeTabs({ itemId, variantId, range }: RangeTabsProps) {
  const t = useTranslations('item.chart');
  return (
    <SegmentedLinks
      label={t('rangeLabel')}
      options={RANGES.map((r) => ({
        label: t(LABELS[r]),
        href: itemHref(itemId, { variant: variantId, range: r }),
        active: r === range,
      }))}
    />
  );
}
