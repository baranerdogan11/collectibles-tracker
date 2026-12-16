import type { HistoryRange, Variant } from '@/lib/api/types';

// What the item page reads from its URL: /items/<item_id>?variant=<variant_id>&range=3m|1y|all

export const RANGES: readonly HistoryRange[] = ['3m', '1y', 'all'];
export const DEFAULT_RANGE: HistoryRange = '1y';

type Param = string | string[] | undefined;

const first = (value: Param) => (Array.isArray(value) ? value[0] : value);

/** The chart range from `?range=`, or 1 year when it is missing or unknown. */
export function parseRange(value: Param): HistoryRange {
  const range = first(value);
  return RANGES.includes(range as HistoryRange) ? (range as HistoryRange) : DEFAULT_RANGE;
}

/** The variant from `?variant=`, or the first one (the API lists the most valuable first). Null if there are none. */
export function pickVariant(variants: Variant[], value: Param): Variant | null {
  const wanted = first(value);
  return variants.find((v) => v.variant_id === wanted) ?? variants[0] ?? null;
}

/** The item id from the URL segment. Links may write ":" as "%3A"; a broken escape is kept as typed. */
export function readItemId(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** A link to an item page. Colons stay readable in the path ("/items/pokemon:tcgp:1"); the rest is escaped. */
export function itemHref(itemId: string, params: { variant?: string; range?: HistoryRange } = {}): string {
  const path = `/items/${encodeURIComponent(itemId).replace(/%3A/gi, ':')}`;
  const query = new URLSearchParams();
  if (params.variant) query.set('variant', params.variant);
  if (params.range) query.set('range', params.range);
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
