import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ItemError from '@/app/items/[itemId]/error';
import { renderItem } from './renderItem';

describe('item error.tsx', () => {
  it('shows the glass error card and asks the server again on “Try again”', async () => {
    const retry = vi.fn();
    renderItem(<ItemError error={new Error('API 500')} retry={retry} />);
    expect(screen.getByRole('heading', { level: 1, name: 'We couldn’t load this item' })).toBeInTheDocument();
    expect(screen.queryByText('API 500')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('is in Turkish for Turkish readers', () => {
    renderItem(<ItemError error={new Error('x')} retry={() => {}} />, { locale: 'tr' });
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });
});
