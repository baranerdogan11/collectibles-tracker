import { describe, expect, it } from 'vitest';
import type { Fx } from '@/lib/api/types';
import { formatMoney } from './formatMoney';

const FX: Fx = { date: '2026-12-15', base: 'USD', rates: { USD: 1, GBP: 0.79, TRY: 34.6 } };

describe('formatMoney', () => {
  it('shows US dollars with two decimals', () => {
    expect(formatMoney(812, 'USD', null, 'en')).toBe('$812.00');
  });

  it('converts to pounds with the day’s rate', () => {
    expect(formatMoney(812, 'GBP', FX, 'en')).toBe('£641.48');
  });

  it('converts to lira with Turkish separators', () => {
    expect(formatMoney(812, 'TRY', FX, 'tr')).toBe('₺28.095,20');
  });

  it('shows the lira sign in English too, so it never looks like the USD fallback', () => {
    expect(formatMoney(812, 'TRY', FX, 'en')).toBe('₺28,095.20');
  });

  it('adds thousands separators', () => {
    expect(formatMoney(11937.5, 'USD', FX, 'en')).toBe('$11,937.50');
  });

  describe('formatMoney falls back to USD', () => {
    it('when there are no exchange rates at all', () => {
      const text = formatMoney(812, 'GBP', null, 'en');
      expect(text).toMatch(/^USD\s812\.00$/);
    });

    it('when the rates lack the chosen currency', () => {
      const fx: Fx = { date: '2026-12-15', base: 'USD', rates: { USD: 1, GBP: 0.79 } };
      const text = formatMoney(812, 'TRY', fx, 'tr');
      expect(text).toMatch(/^USD\s812,00$/);
    });

    it('when a rate is not a usable number', () => {
      const fx = { date: '2026-12-15', base: 'USD', rates: { USD: 1, GBP: 0 } } as Fx;
      expect(formatMoney(812, 'GBP', fx, 'en')).toMatch(/^USD\s812\.00$/);
    });

    it('never shows NaN or undefined', () => {
      for (const fx of [null, { date: 'x', base: 'USD', rates: {} } as Fx]) {
        for (const currency of ['USD', 'GBP', 'TRY'] as const) {
          expect(formatMoney(5, currency, fx, 'en')).not.toMatch(/NaN|undefined/);
        }
      }
    });
  });

  it('shows a dash for a missing or broken price', () => {
    expect(formatMoney(Number.NaN, 'USD', FX, 'en')).toBe('—');
    expect(formatMoney(null as unknown as number, 'GBP', FX, 'en')).toBe('—');
  });
});
