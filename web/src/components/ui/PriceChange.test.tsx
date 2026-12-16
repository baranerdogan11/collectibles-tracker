import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { PriceChange } from './PriceChange';

describe('PriceChange', () => {
  it('shows a rise in the up colour with an "up" label for screen readers', () => {
    const { container } = renderWithIntl(<PriceChange change={0.042} />);
    const el = container.firstElementChild!;
    expect(el).toHaveClass('up');
    expect(el).toHaveTextContent('+4.2%');
    expect(screen.getByText('up')).toBeInTheDocument();
  });

  it('shows a fall in the down colour', () => {
    const { container } = renderWithIntl(<PriceChange change={-0.03} />, { locale: 'tr' });
    const el = container.firstElementChild!;
    expect(el).toHaveClass('down');
    expect(el).toHaveTextContent('-%3,0');
    expect(screen.getByText('düştü')).toBeInTheDocument();
  });

  it('shows a dash and no direction when the change is unknown', () => {
    const { container } = renderWithIntl(<PriceChange change={null} />);
    const el = container.firstElementChild!;
    expect(el).not.toHaveClass('up');
    expect(el).not.toHaveClass('down');
    expect(el).toHaveTextContent('—');
  });
});
