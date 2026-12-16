import { describe, expect, it } from 'vitest';
import type { Mover } from '@/lib/api/types';
import { toMoverRow } from './moverRow';

const mover: Mover = {
  direction: 'up',
  rank: 1,
  variant_id: 'pokemon:tcgp:90083:reverse-holofoil',
  item_id: 'pokemon:tcgp:90083',
  name: 'TV Reporter',
  set_name: 'EX Dragon',
  image_url: 'https://example.com/90083.jpg',
  variant: 'Reverse Holofoil',
  market: 325.26,
  start_price: 12.5,
  change: 25.02,
};

const money = (usd: number) => `$${usd.toFixed(2)}`;

describe('toMoverRow', () => {
  it('links to the item on the moving variant, with set · variant and the formatted price', () => {
    expect(toMoverRow(mover, money)).toEqual({
      key: 'pokemon:tcgp:90083:reverse-holofoil',
      href: '/items/pokemon%3Atcgp%3A90083?variant=pokemon%3Atcgp%3A90083%3Areverse-holofoil',
      imageUrl: 'https://example.com/90083.jpg',
      name: 'TV Reporter',
      subtitle: 'EX Dragon · Reverse Holofoil',
      price: '$325.26',
      change: 25.02,
    });
  });

  it('leaves out a missing set or variant from the subtitle', () => {
    expect(toMoverRow({ ...mover, set_name: null }, money).subtitle).toBe('Reverse Holofoil');
    expect(toMoverRow({ ...mover, variant: null }, money).subtitle).toBe('EX Dragon');
    expect(toMoverRow({ ...mover, set_name: null, variant: null }, money).subtitle).toBe('');
  });
});
