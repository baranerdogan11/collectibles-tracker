import { describe, expect, it } from 'vitest';
import { itemHref, moversHref, parseMoversParams } from './moversParams';

describe('parseMoversParams', () => {
  it('reads window and kind from the URL', () => {
    expect(parseMoversParams({ window: '30', kind: 'sealed' })).toEqual({ window: 30, kind: 'sealed' });
    expect(parseMoversParams({ window: '7', kind: 'single' })).toEqual({ window: 7, kind: 'single' });
  });

  it('defaults to 7 days and all kinds', () => {
    expect(parseMoversParams({})).toEqual({ window: 7, kind: 'all' });
  });

  it('falls back to 7/all for bad values', () => {
    expect(parseMoversParams({ window: '14', kind: 'boxes' })).toEqual({ window: 7, kind: 'all' });
    expect(parseMoversParams({ window: 'error500', kind: 'error500' })).toEqual({ window: 7, kind: 'all' });
    expect(parseMoversParams({ window: '30abc', kind: 'SEALED' })).toEqual({ window: 7, kind: 'all' });
  });

  it('takes the first value when a parameter is repeated', () => {
    expect(parseMoversParams({ window: ['30', '7'], kind: ['sealed', 'single'] })).toEqual({ window: 30, kind: 'sealed' });
  });
});

describe('moversHref', () => {
  it('writes both choices into the URL', () => {
    expect(moversHref({ window: 30, kind: 'sealed' })).toBe('/movers?window=30&kind=sealed');
    expect(moversHref({ window: 7, kind: 'all' })).toBe('/movers?window=7&kind=all');
  });
});

describe('itemHref', () => {
  it('links to the item page on the mover’s variant', () => {
    expect(itemHref({ item_id: 'pokemon:tcgp:616920', variant_id: 'pokemon:tcgp:616920:normal' })).toBe(
      '/items/pokemon%3Atcgp%3A616920?variant=pokemon%3Atcgp%3A616920%3Anormal',
    );
  });

  it('keeps odd characters from breaking the link', () => {
    expect(itemHref({ item_id: 'a/b?c', variant_id: 'x&y' })).toBe('/items/a%2Fb%3Fc?variant=x%26y');
  });
});
