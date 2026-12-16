import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HomeScreen } from './HomeScreen';
import type { MoverRow } from './moverRow';
import { renderHome } from './renderHome';

const rows = (prefix: string, count: number): MoverRow[] =>
  Array.from({ length: count }, (_, i) => ({
    key: `${prefix}${i}`,
    href: `/items/${prefix}${i}?variant=${prefix}${i}v`,
    imageUrl: null,
    name: `${prefix} card ${i}`,
    subtitle: 'Set · Normal',
    price: '$10.00',
    change: prefix === 'up' ? 0.3 : -0.2,
  }));

describe('HomeScreen', () => {
  it('shows the title, the price date, search, risers, fallers, see-all and the collection slot', () => {
    renderHome(<HomeScreen priceDate="Dec 15, 2026" risers={rows('up', 5)} fallers={rows('down', 5)} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(screen.getByText('Prices as of Dec 15, 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search cards and sealed products' })).toHaveAttribute('href', '/search');
    expect(within(screen.getByRole('region', { name: 'Top risers' })).getAllByRole('listitem')).toHaveLength(5);
    expect(within(screen.getByRole('region', { name: 'Top fallers' })).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByRole('link', { name: 'See all movers' })).toHaveAttribute('href', '/movers');
    expect(screen.getByRole('region', { name: 'Your collection' })).toBeInTheDocument();
  });

  it('leaves out the date line when the date is unknown', () => {
    renderHome(<HomeScreen priceDate={null} risers={[]} fallers={[]} />);
    expect(screen.queryByText(/Prices as of/)).not.toBeInTheDocument();
  });

  it('speaks Turkish', () => {
    renderHome(<HomeScreen priceDate="15 Ara 2026" risers={rows('up', 1)} fallers={[]} />, { locale: 'tr' });
    expect(screen.getByRole('heading', { level: 1, name: 'Ana sayfa' })).toBeInTheDocument();
    expect(screen.getByText('15 Ara 2026 itibarıyla fiyatlar')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'En çok yükselenler' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tüm hareketlileri gör' })).toHaveAttribute('href', '/movers');
  });
});
