import type { Kind, Mover, MoversWindow } from '@/lib/api/types';

/** The kind filter on the Movers screen: one kind, or all of them. */
export type MoversKind = Kind | 'all';

export type MoversChoice = { window: MoversWindow; kind: MoversKind };

export const MOVERS_WINDOWS: readonly MoversWindow[] = [7, 30];
export const MOVERS_KINDS: readonly MoversKind[] = ['all', 'single', 'sealed'];

/** The screen shows at most this many rows per list (the API is asked for the same number). */
export const MOVERS_PER_LIST = 20;

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reads `?window=7|30&kind=all|single|sealed`. Anything else (missing, misspelt, hand-typed) falls back
 * to 7 days and all kinds, so a bad link still shows a working screen and never reaches the API.
 */
export function parseMoversParams(params: SearchParams): MoversChoice {
  const window = MOVERS_WINDOWS.find((w) => String(w) === first(params.window)) ?? 7;
  const kind = MOVERS_KINDS.find((k) => k === first(params.kind)) ?? 'all';
  return { window, kind };
}

/** The Movers screen's URL for a choice. Both values are always written, so every tab has one address. */
export function moversHref({ window, kind }: MoversChoice): string {
  return `/movers?${new URLSearchParams({ window: String(window), kind })}`;
}

/** The item page, opened on the variant that moved (an item can have several printings). */
export function itemHref({ item_id, variant_id }: Pick<Mover, 'item_id' | 'variant_id'>): string {
  return `/items/${encodeURIComponent(item_id)}?${new URLSearchParams({ variant: variant_id })}`;
}
