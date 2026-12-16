import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OfflineView } from './OfflineView';
import { renderWithSettings } from './renderWithSettings';

describe('OfflineView', () => {
  const realLocation = window.location;
  afterEach(() => Object.defineProperty(window, 'location', { value: realLocation, configurable: true }));

  it('says the reader is offline and reloads the page on Try again', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...realLocation, reload }, configurable: true });
    renderWithSettings(<OfflineView />, 'tr');
    expect(screen.getByRole('heading', { level: 1, name: 'Çevrimdışısınız' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }));
    expect(reload).toHaveBeenCalledOnce();
  });
});
