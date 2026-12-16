import { describe, expect, it } from 'vitest';
import type { Variant } from '@/lib/api/types';
import { itemHref, parseRange, pickVariant, readItemId } from './itemParams';

const variant = (variant_id: string): Variant => ({
  variant_id,
  variant: variant_id,
  last_date: '2026-12-15',
  market: 1,
  low: null,
  high: null,
  change_7d: null,
  change_30d: null,
  reading: null,
});

describe('item page parameters', () => {
  it('reads the range, falling back to 1y', () => {
    expect(parseRange('3m')).toBe('3m');
    expect(parseRange('all')).toBe('all');
    expect(parseRange(undefined)).toBe('1y');
    expect(parseRange('5y')).toBe('1y');
    expect(parseRange(['3m', 'all'])).toBe('3m');
  });

  it('picks the asked variant, else the first (most valuable)', () => {
    const variants = [variant('a:normal'), variant('a:holo')];
    expect(pickVariant(variants, 'a:holo')?.variant_id).toBe('a:holo');
    expect(pickVariant(variants, undefined)?.variant_id).toBe('a:normal');
    expect(pickVariant(variants, 'nope')?.variant_id).toBe('a:normal');
    expect(pickVariant([], undefined)).toBeNull();
  });

  it('builds links that keep the colons readable and encode the rest', () => {
    expect(itemHref('pokemon:tcgp:1', { variant: 'pokemon:tcgp:1:normal', range: '3m' })).toBe(
      '/items/pokemon:tcgp:1?variant=pokemon%3Atcgp%3A1%3Anormal&range=3m',
    );
    expect(itemHref('a b/c')).toBe('/items/a%20b%2Fc');
  });

  it('decodes the id from the URL, and survives a broken escape', () => {
    expect(readItemId('pokemon%3Atcgp%3A1')).toBe('pokemon:tcgp:1');
    expect(readItemId('pokemon:tcgp:1')).toBe('pokemon:tcgp:1');
    expect(readItemId('%E0%A4%A')).toBe('%E0%A4%A');
  });
});
