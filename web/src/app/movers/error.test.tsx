import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Component, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { renderMovers } from '@/features/movers/renderMovers.test-utils';
import MoversError from './error';

/** A small stand-in for the boundary Next.js puts around the page: shows error.tsx when the page throws. */
class Boundary extends Component<{ retry: () => void; children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  render() {
    return this.state.error ? <MoversError error={this.state.error} retry={this.props.retry} /> : this.props.children;
  }
}

function BrokenPage(): never {
  throw new ApiError(500, '/movers?window=7&limit=20');
}

describe('movers error.tsx', () => {
  it('shows the title and a glass error card instead of a blank page when the API fails', async () => {
    const retry = vi.fn();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderMovers(
      <Boundary retry={retry}>
        <BrokenPage />
      </Boundary>,
    );
    quiet.mockRestore();
    expect(screen.getByRole('heading', { level: 1, name: 'Movers' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load the movers right now.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('500');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('speaks Turkish', () => {
    renderMovers(<MoversError error={new Error('x')} retry={() => {}} />, { locale: 'tr' });
    expect(screen.getByRole('heading', { level: 1, name: 'Hareketliler' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Hareketlileri şu an yükleyemedik.');
  });
});
