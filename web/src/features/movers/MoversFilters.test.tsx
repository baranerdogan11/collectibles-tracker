import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MoversFilters } from './MoversFilters';
import { renderMovers } from './renderMovers.test-utils';

describe('MoversFilters', () => {
  it('shows the window tabs as links that keep the chosen kind', () => {
    renderMovers(<MoversFilters window={7} kind="sealed" />);
    const tabs = within(screen.getByRole('navigation', { name: 'Time window' }));
    expect(tabs.getByRole('link', { name: '7 days' })).toHaveAttribute('aria-current', 'page');
    expect(tabs.getByRole('link', { name: '7 days' })).toHaveAttribute('href', '/movers?window=7&kind=sealed');
    expect(tabs.getByRole('link', { name: '30 days' })).not.toHaveAttribute('aria-current');
    expect(tabs.getByRole('link', { name: '30 days' })).toHaveAttribute('href', '/movers?window=30&kind=sealed');
  });

  it('shows the kind filter as links that keep the chosen window', () => {
    renderMovers(<MoversFilters window={30} kind="all" />);
    const kinds = within(screen.getByRole('navigation', { name: 'Item type' }));
    expect(kinds.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
    expect(kinds.getByRole('link', { name: 'Singles' })).toHaveAttribute('href', '/movers?window=30&kind=single');
    expect(kinds.getByRole('link', { name: 'Sealed' })).toHaveAttribute('href', '/movers?window=30&kind=sealed');
    expect(kinds.getAllByRole('link')).toHaveLength(3);
  });

  it('speaks Turkish', () => {
    renderMovers(<MoversFilters window={30} kind="single" />, { locale: 'tr' });
    expect(screen.getByRole('link', { name: '30 gün' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Tekli kartlar' })).toHaveAttribute('aria-current', 'page');
  });
});
