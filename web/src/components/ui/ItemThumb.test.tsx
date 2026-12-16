import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { ItemThumb } from './ItemThumb';

describe('ItemThumb', () => {
  it('shows placeholder for null src', () => {
    renderWithIntl(<ItemThumb src={null} alt="Charizard ex" kind="sealed" />);
    const placeholder = screen.getByRole('img', { name: 'Charizard ex (no image)' });
    expect(placeholder.tagName).toBe('SPAN');
    expect(placeholder).toHaveAttribute('data-kind', 'sealed');
  });

  it('uses a generic icon when the kind is unknown', () => {
    renderWithIntl(<ItemThumb src={null} alt="Mystery" />);
    expect(screen.getByRole('img')).toHaveAttribute('data-kind', 'generic');
  });

  it('hides a decorative placeholder from screen readers', () => {
    const { container } = renderWithIntl(<ItemThumb src={null} alt="" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows the picture with its alt text and size', () => {
    renderWithIntl(<ItemThumb src="https://example.com/c.jpg" alt="Charizard ex" size={96} />);
    const img = screen.getByRole('img', { name: 'Charizard ex' });
    expect(img).toHaveAttribute('src', 'https://example.com/c.jpg');
    expect(img).toHaveAttribute('width', '96');
  });

  it('falls back on a broken picture and tries again when the src changes', () => {
    const { rerender } = renderWithIntl(<ItemThumb src="https://example.com/bad.jpg" alt="Box" kind="sealed" />);
    fireEvent.error(screen.getByRole('img', { name: 'Box' }));
    expect(screen.getByRole('img', { name: 'Box (no image)' })).toBeInTheDocument();

    rerender(<ItemThumb src="https://example.com/good.jpg" alt="Box" kind="sealed" />);
    expect(screen.getByRole('img', { name: 'Box' })).toHaveAttribute('src', 'https://example.com/good.jpg');
  });
});
