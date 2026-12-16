import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { isActive, NavBar } from './NavBar';

let pathname = '/movers';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

describe('NavBar', () => {
  it('links the four screens and marks the current one', () => {
    pathname = '/movers';
    renderWithIntl(<NavBar />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('link', { name: 'Movers' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('shows Turkish labels', () => {
    pathname = '/';
    renderWithIntl(<NavBar />, { locale: 'tr' });
    expect(screen.getByRole('link', { name: 'Ana sayfa' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('isActive', () => {
  it('matches Home only exactly and other sections by prefix', () => {
    expect(isActive('/', '/')).toBe(true);
    expect(isActive('/search', '/')).toBe(false);
    expect(isActive('/search', '/search')).toBe(true);
    expect(isActive('/searching', '/search')).toBe(false);
  });
});
