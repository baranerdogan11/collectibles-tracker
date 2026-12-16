import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RangeTabs } from './RangeTabs';
import { renderItem } from './renderItem';

describe('RangeTabs', () => {
  it('offers 3M, 1Y and All as links that keep the variant', () => {
    renderItem(<RangeTabs itemId="pokemon:tcgp:1" variantId="pokemon:tcgp:1:normal" range="1y" />);
    expect(screen.getByRole('navigation', { name: 'Time range' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1Y' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: '3M' })).toHaveAttribute(
      'href',
      '/items/pokemon:tcgp:1?variant=pokemon%3Atcgp%3A1%3Anormal&range=3m',
    );
    expect(screen.getByRole('link', { name: 'All' })).toHaveAttribute('href', expect.stringContaining('range=all'));
  });

  it('is in Turkish for Turkish readers', () => {
    renderItem(<RangeTabs itemId="x" variantId="y" range="all" />, { locale: 'tr' });
    expect(screen.getByRole('link', { name: 'Tümü' })).toHaveAttribute('aria-current', 'page');
  });
});
