import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { ItemThumb } from './ItemThumb';

describe('ItemThumb', () => {
  it('shows placeholder for null src', () => {
    renderWithIntl(<ItemThumb src={null} alt="Charizard ex" kind="sealed" />);
    expect(screen.queryByRole('img', { name: 'Charizard ex' })).not.toBeInTheDocument();
    const placeholder = screen.getByRole('img', { name: 'No image' });
    expect(placeholder).toHaveAttribute('data-kind', 'sealed');
  });

  it('uses a generic icon when the kind is unknown', () => {
    renderWithIntl(<ItemThumb src={null} alt="Mystery" />);
    expect(screen.getByRole('img', { name: 'No image' })).toHaveAttribute('data-kind', 'generic');
  });

  it('shows the picture with its alt text and size', () => {
    renderWithIntl(<ItemThumb src="https://example.com/c.jpg" alt="Charizard ex" size={96} />);
    const img = screen.getByRole('img', { name: 'Charizard ex' });
    expect(img).toHaveAttribute('src', 'https://example.com/c.jpg');
    expect(img).toHaveAttribute('width', '96');
  });
});
