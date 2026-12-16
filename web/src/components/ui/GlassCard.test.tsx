import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GlassCard } from './GlassCard';

describe('GlassCard', () => {
  it('renders the chosen element with glass and padding classes', () => {
    render(
      <GlassCard as="section" padding="lg" className="extra" aria-label="Card">
        hello
      </GlassCard>,
    );
    const card = screen.getByRole('region', { name: 'Card' });
    expect(card.tagName).toBe('SECTION');
    expect(card).toHaveClass('card', 'lg', 'extra');
  });
});
