import { useTranslations } from 'next-intl';
import { SegmentedLinks } from '@/components/ui/SegmentedLinks';
import type { HistoryRange, Variant } from '@/lib/api/types';
import { itemHref } from './itemParams';

type VariantPickerProps = {
  itemId: string;
  variants: Variant[];
  activeId: string;
  range: HistoryRange;
};

/** Switches between an item's printings (Normal, Holofoil…). The choice lives in the URL as ?variant=. */
export function VariantPicker({ itemId, variants, activeId, range }: VariantPickerProps) {
  const t = useTranslations('item.variant');
  if (variants.length < 2) return null;
  return (
    <SegmentedLinks
      label={t('label')}
      options={variants.map((v) => ({
        label: v.variant ?? v.variant_id,
        href: itemHref(itemId, { variant: v.variant_id, range }),
        active: v.variant_id === activeId,
      }))}
    />
  );
}
