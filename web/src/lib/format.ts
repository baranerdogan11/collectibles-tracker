import type { Locale } from './locales';

/** Shown wherever a number is missing. */
export const EMPTY_VALUE = '—';

const changeFormats = new Map<Locale, Intl.NumberFormat>();
const percentFormats = new Map<Locale, Intl.NumberFormat>();
const dateFormats = new Map<Locale, Intl.DateTimeFormat>();

function cached<T>(store: Map<Locale, T>, locale: Locale, make: () => T): T {
  let value = store.get(locale);
  if (!value) {
    value = make();
    store.set(locale, value);
  }
  return value;
}

/** A price change as a signed percent with one decimal: 0.042 → "+4.2%" (en), -0.03 → "-%3,0" (tr). */
export function formatChange(change: number | null, locale: Locale): string {
  if (change === null || !Number.isFinite(change)) return EMPTY_VALUE;
  const fmt = cached(changeFormats, locale, () =>
    new Intl.NumberFormat(locale, {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
      signDisplay: 'exceptZero',
    }),
  );
  return fmt.format(change);
}

/** A share without a sign: 0.25 → "25.0%" (en), "%25,0" (tr). */
export function formatPercent(value: number | null, locale: Locale): string {
  if (value === null || !Number.isFinite(value)) return EMPTY_VALUE;
  const fmt = cached(percentFormats, locale, () =>
    new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  );
  return fmt.format(value);
}

/**
 * An API date ("2026-12-15") as "Dec 15, 2026" (en) or "15 Ara 2026" (tr).
 * Read and written in UTC so the day never shifts with the reader's time zone.
 */
export function formatDate(iso: string, locale: Locale): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  const fmt = cached(dateFormats, locale, () =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
  );
  return fmt.format(date);
}
