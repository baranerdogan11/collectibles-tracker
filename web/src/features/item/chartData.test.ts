import { describe, expect, it } from 'vitest';
import { addDays, chartDomain, toChartPoints, zoneBands } from './chartData';

describe('chart data', () => {
  it('dates each price from start_date and keeps nulls as gaps', () => {
    expect(toChartPoints('2026-12-30', [1, null, 3])).toEqual([
      { date: '2026-12-30', price: 1 },
      { date: '2026-12-31', price: null },
      { date: '2027-01-01', price: 3 },
    ]);
  });

  it('adds days in UTC', () => {
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
  });

  it('fits the prices and the usual range, with some room around them', () => {
    const [min, max] = chartDomain([10, null, 20], { low: 5, typical: 12, high: 15 })!;
    expect(min).toBeLessThan(5);
    expect(max).toBeGreaterThan(20);
    expect(min).toBeGreaterThanOrEqual(0);
  });

  it('gives a flat line some height', () => {
    const [min, max] = chartDomain([7, 7], null)!;
    expect(min).toBeLessThan(7);
    expect(max).toBeGreaterThan(7);
  });

  it('has no domain without prices', () => {
    expect(chartDomain([null, null], null)).toBeNull();
  });

  it('cuts the chart into good deal, fair and pricey bands', () => {
    expect(zoneBands([0, 100], { low: 40, typical: 50, high: 60 })).toEqual([
      { zone: 'good', y1: 0, y2: 40 },
      { zone: 'fair', y1: 40, y2: 60 },
      { zone: 'pricey', y1: 60, y2: 100 },
    ]);
    expect(zoneBands([0, 100], null)).toEqual([]);
  });
});
