import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderHome } from '@/features/home/renderHome';
import HomeError from './error';

describe('Home error boundary', () => {
  it('shows a glass error card with Try again, which retries the page', async () => {
    const retry = vi.fn();
    const reset = vi.fn();
    renderHome(<HomeError error={new Error('API 500 for /movers')} retry={retry} reset={reset} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(reset).not.toHaveBeenCalled();
  });

  it('keeps the title and the search entry working while the API is down', () => {
    renderHome(<HomeError error={new Error('down')} retry={vi.fn()} reset={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search cards and sealed products' })).toHaveAttribute('href', '/search');
  });

  it('never shows the error message itself', () => {
    renderHome(<HomeError error={new Error('secret stack detail')} retry={vi.fn()} reset={vi.fn()} />);
    expect(screen.queryByText(/secret stack detail/)).not.toBeInTheDocument();
  });

  it('speaks Turkish', () => {
    renderHome(<HomeError error={new Error('down')} retry={vi.fn()} reset={vi.fn()} />, { locale: 'tr' });
    expect(screen.getByRole('heading', { level: 1, name: 'Ana sayfa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });
});
