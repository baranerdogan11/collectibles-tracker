import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CollectionCard } from './CollectionCard';
import { renderHome } from './renderHome';

describe('CollectionCard', () => {
  it('says the collection arrives with sign-in and has no dead buttons or links', () => {
    renderHome(<CollectionCard />);
    const card = screen.getByRole('region', { name: 'Your collection' });
    expect(card).toHaveTextContent('arrives with sign-in');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
