import type { PaidSuggestion } from '@/lib/api/types';

// The reading is shown from codes, in the reader's language (the API's line_* texts are English only).

export type PositionKey = 'below' | 'bottom' | 'middle' | 'top' | 'above';

/** Where today's price sits in its usual range, as a message key. Same cut-offs as ct/model/interpret.py. */
export function positionKey(position: number | null): PositionKey | null {
  if (position === null || !Number.isFinite(position)) return null;
  if (position > 1) return 'above';
  if (position < 0) return 'below';
  if (position >= 0.66) return 'top';
  if (position <= 0.33) return 'bottom';
  return 'middle';
}

type SuggestionCode = NonNullable<PaidSuggestion['suggestion']>;

const SUGGESTION_KEYS = {
  good_time_to_offer: 'goodTimeToOffer',
  fair_price: 'fairPrice',
  pull_back: 'pullBack',
  not_enough_signal: 'notEnoughSignal',
  not_enough_data: 'notEnoughData',
} as const satisfies Record<SuggestionCode, string>;

export type SuggestionKey = (typeof SUGGESTION_KEYS)[SuggestionCode];

/** The API's snake_case suggestion code as a camelCase message key. */
export function suggestionKey(code: PaidSuggestion['suggestion']): SuggestionKey | null {
  return code ? (SUGGESTION_KEYS[code] ?? null) : null;
}
