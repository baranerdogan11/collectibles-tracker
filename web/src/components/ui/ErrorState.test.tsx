import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { ErrorState } from './ErrorState';

describe('ErrorState', () => {
  it('calls onRetry on click', async () => {
    const onRetry = vi.fn();
    renderWithIntl(<ErrorState onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('has no button when there is nothing to retry, and no generic body under a custom title', () => {
    renderWithIntl(<ErrorState title="Not found" titleAs="h1" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Not found' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).not.toHaveTextContent('We couldn’t load this right now.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows a custom body', () => {
    renderWithIntl(<ErrorState title="Offline" body="Check your connection." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Check your connection.');
  });
});
