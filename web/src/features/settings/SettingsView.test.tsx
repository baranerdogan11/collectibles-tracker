import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithSettings } from './renderWithSettings';

vi.mock('./actions', () => ({ setPreference: vi.fn() }));

const { SettingsView } = await import('./SettingsView');

describe('SettingsView', () => {
  it('shows language and currency as radio groups with the current values checked', () => {
    renderWithSettings(<SettingsView locale="tr" currency="GBP" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();

    const language = screen.getByRole('group', { name: 'Language' });
    expect(language).toContainElement(screen.getByRole('radio', { name: 'English' }));
    expect(screen.getByRole('radio', { name: 'Türkçe' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'English' })).not.toBeChecked();

    const currency = screen.getByRole('group', { name: 'Currency' });
    expect(currency).toContainElement(screen.getByRole('radio', { name: 'British pound (£)' }));
    expect(screen.getByRole('radio', { name: 'British pound (£)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'US dollar ($)' })).not.toBeChecked();
  });

  it('shows the dark-theme note, the about line and the install card', () => {
    renderWithSettings(<SettingsView locale="en" currency="USD" />);
    expect(screen.getByText('Dark theme only for now.')).toBeInTheDocument();
    expect(screen.getByText(/Price data from TCGplayer via tcgcsv\.com/)).toBeInTheDocument();
    expect(screen.getByText(/converted to your currency daily/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Install the app' })).toBeInTheDocument();
  });

  it('is in Turkish when the app is', () => {
    renderWithSettings(<SettingsView locale="tr" currency="TRY" />, 'tr');
    expect(screen.getByRole('heading', { level: 1, name: 'Ayarlar' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Para birimi' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Türk lirası (₺)' })).toBeChecked();
    expect(screen.getByText('Şimdilik yalnızca koyu tema var.')).toBeInTheDocument();
  });
});
