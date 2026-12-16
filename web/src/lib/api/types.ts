// The exact shapes the live API sends (api/app.py). Field names stay snake_case, as the API writes them.
// Prices are US dollars; show them only through formatMoney / useMoney / getMoney.
// Dates are "YYYY-MM-DD" strings; timestamps are ISO strings.
//
// The API's line_trend, line_position and line_suggestion are English only: never display them.
// Build the text from the trend and position codes in the screen's message file instead.

import type { Currency } from '@/lib/locales';

export type Kind = 'single' | 'sealed';
export type Trend = 'rising' | 'falling' | 'steady' | 'unknown';
export type HistoryRange = '3m' | '1y' | 'all';
export type MoversWindow = 7 | 30;

/** What a paid field answers until accounts and payments arrive (Features 6 and 8). */
export type Locked = { locked: true };

/** GET /health */
export type Health = {
  ok: boolean;
  /** The day of the prices now live, or null before the first publish. */
  price_date: string | null;
  published_at: string | null;
};

/** One row of GET /search: an item with its most valuable variant. */
export type SearchResult = {
  item_id: string;
  name: string;
  set_name: string | null;
  number: string | null;
  kind: Kind;
  rarity: string | null;
  image_url: string | null;
  variant_id: string;
  variant: string | null;
  market: number;
};

/** GET /search?q= */
export type SearchResponse = { query: string; results: SearchResult[] };

/** The paid part of a reading, once unlocked. */
export type PaidSuggestion = {
  suggestion: 'good_time_to_offer' | 'fair_price' | 'pull_back' | 'not_enough_signal' | 'not_enough_data' | null;
  offer_low: number | null;
  /** English only: never display. */
  line_suggestion: string | null;
};

/** The plain reading under a variant's chart. */
export type Reading = {
  usual_low: number | null;
  typical: number | null;
  usual_high: number | null;
  /** 0 = bottom of the usual range, 1 = top; below 0 or above 1 = outside it. */
  position: number | null;
  trend: Trend;
  /** English only: never display. */
  line_trend: string | null;
  /** English only: never display. */
  line_position: string | null;
  suggestion: Locked | PaidSuggestion;
};

/** One printing of an item (Normal, Holofoil, Reverse Holofoil…). */
export type Variant = {
  variant_id: string;
  variant: string | null;
  last_date: string;
  market: number;
  low: number | null;
  high: number | null;
  /** 0.042 = up 4.2% over 7 days; null when there was no price 7 days ago. */
  change_7d: number | null;
  change_30d: number | null;
  /** null when the item is too new (or too cheap) to read. */
  reading: Reading | null;
};

/** GET /items/{item_id}. Variants come most valuable first. */
export type Item = {
  item_id: string;
  name: string;
  number: string | null;
  kind: Kind;
  rarity: string | null;
  image_url: string | null;
  /** The item's TCGplayer page. */
  url: string | null;
  set_id: string | null;
  set_name: string | null;
  release_date: string | null;
  variants: Variant[];
};

/** GET /variants/{id}/history. prices[i] is the price on start_date + i days; null = no price that day (a gap). */
export type History = {
  variant_id: string;
  range: HistoryRange;
  start_date: string;
  prices: (number | null)[];
  usual_range: { low: number; typical: number; high: number } | null;
  /** Dates of unusually big one-day moves, for dots on the chart. */
  big_moves: string[];
};

/** One row of GET /movers. */
export type Mover = {
  direction: 'up' | 'down';
  rank: number;
  variant_id: string;
  item_id: string;
  name: string;
  set_name: string | null;
  image_url: string | null;
  variant: string | null;
  market: number;
  start_price: number;
  /** 0.25 = up 25% over the window. */
  change: number;
};

/** GET /movers?window=&kind= */
export type Movers = {
  window: MoversWindow;
  /** null = all kinds. */
  kind: Kind | null;
  risers: Mover[];
  fallers: Mover[];
};

/** One horizon of the paid forecast fan. */
export type ForecastHorizon = {
  horizon: number;
  date: string;
  status: 'ok' | 'not_enough_signal';
  price_p10: number | null;
  price_p50: number | null;
  price_p90: number | null;
};

/** GET /variants/{id}/forecast */
export type Forecast =
  | ({ variant_id: string } & Locked)
  | { variant_id: string; locked: false; horizons: ForecastHorizon[] };

/** GET /fx: how many of each currency one US dollar buys, on `date` (the last ECB working day). */
export type Fx = {
  date: string;
  base: 'USD';
  rates: Partial<Record<Currency, number>>;
};
