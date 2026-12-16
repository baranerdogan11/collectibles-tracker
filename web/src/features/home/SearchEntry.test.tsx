import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderHome } from './renderHome';
import { SearchEntry } from './SearchEntry';

describe('SearchEntry', () => {
  it('is a link to the Search screen that looks like a search field', () => {
    renderHome(<SearchEntry />);
    const link = screen.getByRole('link', { name: 'Search cards and sealed products' });
    expect(link).toHaveAttribute('href', '/search');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('speaks Turkish', () => {
    renderHome(<SearchEntry />, { locale: 'tr' });
    expect(screen.getByRole('link', { name: 'Kart ve kapalı kutu ürün ara' })).toHaveAttribute('href', '/search');
  });
});
