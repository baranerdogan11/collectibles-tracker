import Link from 'next/link';
import { ItemThumb } from './ItemThumb';
import { PriceChange } from './PriceChange';
import styles from './ItemRow.module.css';

type ItemRowProps = {
  href: string;
  imageUrl: string | null;
  kind?: 'single' | 'sealed';
  name: string;
  subtitle: string;
  /** Already formatted with formatMoney. */
  price: string;
  /** Leave out when the list has no change to show (Search); null shows "—". */
  change?: number | null;
};

/** One tappable item in a list: thumbnail, name, subtitle, price and change. */
export function ItemRow({ href, imageUrl, kind, name, subtitle, price, change }: ItemRowProps) {
  return (
    <Link href={href} className={styles.row}>
      <ItemThumb src={imageUrl} alt="" kind={kind} size={48} />
      <span className={styles.text}>
        <span className={styles.name}>{name}</span>
        <span className={styles.subtitle}>{subtitle}</span>
      </span>
      <span className={styles.numbers}>
        <span className={styles.price}>{price}</span>
        {change !== undefined && <PriceChange change={change} />}
      </span>
    </Link>
  );
}
