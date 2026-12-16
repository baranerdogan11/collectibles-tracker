import { useLocale, useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import { ItemThumb } from '@/components/ui/ItemThumb';
import { PriceChange } from '@/components/ui/PriceChange';
import type { Item, Variant } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { isLocale } from '@/lib/locales';
import styles from './ItemHeader.module.css';

type ItemHeaderProps = {
  item: Item;
  /** The variant on show; null when the item has no prices yet. */
  variant: Variant | null;
  money: (usd: number) => string;
};

/** Picture, name, set and number, and the chosen variant's price with its 7- and 30-day change. */
export function ItemHeader({ item, variant, money }: ItemHeaderProps) {
  const t = useTranslations('item.header');
  const raw = useLocale();
  const locale = isLocale(raw) ? raw : 'en';
  const subtitle = [item.number && t('number', { number: item.number }), item.rarity].filter(Boolean).join(' · ');

  return (
    <GlassCard as="section" padding="md" className={styles.header}>
      <ItemThumb src={item.image_url} alt={item.name} kind={item.kind} size={96} />
      <div className={styles.text}>
        <h1 className={styles.name}>{item.name}</h1>
        {item.set_name && <p className={styles.set}>{item.set_name}</p>}
        {subtitle && <p className={styles.meta}>{subtitle}</p>}
      </div>
      {variant && (
        <div className={styles.price}>
          <span className="visually-hidden">{t('price')}</span>
          <span className={styles.amount}>{money(variant.market)}</span>
          <span className={styles.asOf}>{t('priceOn', { date: formatDate(variant.last_date, locale) })}</span>
          <dl className={styles.changes}>
            <div>
              <dt>{t('change7d')}</dt>
              <dd>
                <PriceChange change={variant.change_7d} />
              </dd>
            </div>
            <div>
              <dt>{t('change30d')}</dt>
              <dd>
                <PriceChange change={variant.change_30d} />
              </dd>
            </div>
          </dl>
        </div>
      )}
    </GlassCard>
  );
}
