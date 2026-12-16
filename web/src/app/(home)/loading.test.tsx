import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderHome } from '@/features/home/renderHome';
import HomeLoading from './loading';

describe('Home loading', () => {
  it('shows the title, a working search entry and a loading status', () => {
    renderHome(<HomeLoading />);
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search cards and sealed products' })).toHaveAttribute('href', '/search');
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });
});
