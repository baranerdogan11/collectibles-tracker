import type { History } from '@/lib/api/types';

export type ChartPoint = { date: string; price: number | null };
export type Zone = 'good' | 'fair' | 'pricey';
export type ZoneBand = { zone: Zone; y1: number; y2: number };
type UsualRange = History['usual_range'];

/** "2026-12-30" + 2 days → "2027-01-01", counted in UTC so no day is skipped or repeated. */
export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** One point per day from start_date. A null price stays null, so the line breaks there instead of falling to 0. */
export function toChartPoints(startDate: string, prices: (number | null)[]): ChartPoint[] {
  return prices.map((price, i) => ({ date: addDays(startDate, i), price }));
}

/** The price axis: every price and the usual range fit, with 8% room above and below. Null when nothing is priced. */
export function chartDomain(prices: (number | null)[], usual: UsualRange): [number, number] | null {
  const values = prices.filter((p): p is number => p !== null && Number.isFinite(p));
  if (values.length === 0) return null;
  if (usual) values.push(usual.low, usual.high);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = (high - low) * 0.08 || Math.abs(high) * 0.05 || 1;
  return [Math.max(0, low - pad), high + pad];
}

/** The three price zones, bottom to top: below the usual range, inside it, above it. */
export function zoneBands([min, max]: [number, number], usual: UsualRange): ZoneBand[] {
  if (!usual) return [];
  return [
    { zone: 'good', y1: min, y2: usual.low },
    { zone: 'fair', y1: usual.low, y2: usual.high },
    { zone: 'pricey', y1: usual.high, y2: max },
  ];
}
