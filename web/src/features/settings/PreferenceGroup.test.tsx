import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithSettings } from './renderWithSettings';

const setPreference = vi.fn();
vi.mock('./actions', () => ({ setPreference: (...args: unknown[]) => setPreference(...args) }));

const { PreferenceGroup } = await import('./PreferenceGroup');

const CURRENCIES = [
  { value: 'USD', label: 'US dollar ($)' },
  { value: 'GBP', label: 'British pound (£)' },
  { value: 'TRY', label: 'Turkish lira (₺)' },
];

function renderGroup() {
  return renderWithSettings(
    <PreferenceGroup setting="currency" legend="Currency" options={CURRENCIES} current="USD" />,
  );
}

describe('PreferenceGroup', () => {
  beforeEach(() => {
    // Braces matter: a function returned from beforeEach runs as clean-up after the test.
    setPreference.mockReset();
  });

  it('is a named group of radios with the current value checked', () => {
    renderGroup();
    const group = screen.getByRole('group', { name: 'Currency' });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'US dollar ($)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'British pound (£)' })).not.toBeChecked();
  });

  it('saves a new choice and says so', async () => {
    setPreference.mockResolvedValue({ ok: true });
    renderGroup();
    await userEvent.click(screen.getByRole('radio', { name: 'British pound (£)' }));
    expect(setPreference).toHaveBeenCalledWith('currency', 'GBP');
    expect(screen.getByRole('radio', { name: 'British pound (£)' })).toBeChecked();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved'));
  });

  it('goes back to the old choice and says so when saving fails', async () => {
    setPreference.mockResolvedValue({ ok: false });
    renderGroup();
    await userEvent.click(screen.getByRole('radio', { name: 'Turkish lira (₺)' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Couldn’t save that'));
    expect(screen.getByRole('radio', { name: 'US dollar ($)' })).toBeChecked();
  });

  it('also goes back when the request itself fails (offline)', async () => {
    setPreference.mockImplementation(async () => {
      throw new TypeError('Failed to fetch');
    });
    renderGroup();
    await userEvent.click(screen.getByRole('radio', { name: 'Turkish lira (₺)' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Couldn’t save that'));
    expect(screen.getByRole('radio', { name: 'US dollar ($)' })).toBeChecked();
  });

  it('lets the latest click win when an older save answers late', async () => {
    let failSlowSave: (value: { ok: boolean }) => void = () => {};
    setPreference
      .mockImplementationOnce(() => new Promise((resolve) => (failSlowSave = resolve))) // GBP: slow, will fail
      .mockResolvedValueOnce({ ok: true }); // TRY: fast, succeeds
    renderGroup();
    await userEvent.click(screen.getByRole('radio', { name: 'British pound (£)' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Turkish lira (₺)' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved'));
    await act(async () => failSlowSave({ ok: false }));
    expect(screen.getByRole('radio', { name: 'Turkish lira (₺)' })).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  it('follows a new saved value from the server', () => {
    const { rerender } = renderGroup();
    rerender(<PreferenceGroup setting="currency" legend="Currency" options={CURRENCIES} current="TRY" />);
    expect(screen.getByRole('radio', { name: 'Turkish lira (₺)' })).toBeChecked();
  });
});
