import type { Mover } from '@/lib/api/types';

/** What one mover row on Home needs: ItemRow's props plus a React key. The price arrives already formatted. */
export type MoverRow = {
  key: string;
  href: string;
  imageUrl: string | null;
  name: string;
  subtitle: string;
  price: string;
  change: number | null;
};

/**
 * Turns one /movers answer row into a Home row. The link opens the item on the variant that moved
 * (the same link the Movers screen uses), and the subtitle is "set · variant", leaving out what is missing.
 */
export function toMoverRow(mover: Mover, money: (usd: number) => string): MoverRow {
  const itemId = encodeURIComponent(mover.item_id);
  const variantId = encodeURIComponent(mover.variant_id);
  return {
    key: mover.variant_id,
    href: `/items/${itemId}?variant=${variantId}`,
    imageUrl: mover.image_url,
    name: mover.name,
    subtitle: [mover.set_name, mover.variant].filter(Boolean).join(' · '),
    price: money(mover.market),
    change: mover.change,
  };
}
