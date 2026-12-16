import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import item from '@/lib/api/fixtures/item-pokemon_tcgp_126048.json';
import type { Item } from '@/lib/api/types';
import { ItemHeader } from './ItemHeader';
import { moneyFor, renderItem } from './renderItem';

const box = item as Item;

describe('ItemHeader', () => {
  it('shows the name as the page heading, the set, the price and both changes', () => {
    renderItem(<ItemHeader item={box} variant={box.variants[0]!} money={moneyFor()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Sun & Moon Booster Box' })).toBeInTheDocument();
    expect(screen.getByText('SM Base Set')).toBeInTheDocument();
    expect(screen.getByText('$1,035.58')).toBeInTheDocument();
    expect(screen.getByText('7 days')).toBeInTheDocument();
    expect(screen.getByText('30 days')).toBeInTheDocument();
    expect(screen.getByText('+0.3%')).toBeInTheDocument();
    expect(screen.getByText('Price on Dec 15, 2026')).toBeInTheDocument();
  });

  it('shows prices in the reader’s currency', () => {
    renderItem(
      <ItemHeader item={box} variant={box.variants[0]!} money={moneyFor('en', 'GBP', { date: '2026-12-15', base: 'USD', rates: { GBP: 0.5 } })} />,
    );
    expect(screen.getByText('£517.79')).toBeInTheDocument();
  });
});
