import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('is a real button with the primary style by default', () => {
    render(<Button>Save</Button>);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn).toHaveClass('primary');
  });

  it('becomes a link when given href', () => {
    render(
      <Button href="/movers" variant="ghost">
        See all
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'See all' });
    expect(link).toHaveAttribute('href', '/movers');
    expect(link).toHaveClass('ghost');
  });
});

describe('Button as a link', () => {
  it('passes aria-label and other attributes through to the link', () => {
    render(<Button href="/search" aria-label="Open search" data-testid="go" variant="ghost">🔍</Button>);
    const link = screen.getByRole('link', { name: 'Open search' });
    expect(link).toHaveAttribute('data-testid', 'go');
  });
});
