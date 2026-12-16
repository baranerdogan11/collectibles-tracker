import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import movers7 from '@/lib/api/fixtures/movers-7-all.json';
import { renderHome } from '@/features/home/renderHome';
import type { Movers } from '@/lib/api/types';

const api = vi.hoisted(() => ({ getHealth: vi.fn(), getMovers: vi.fn() }));
vi.mock('@/lib/api/server', () => api);
vi.mock('@/lib/money/getMoney', () => ({ getMoney: async () => (usd: number) => `$${usd.toFixed(2)}` }));
vi.mock('@/lib/prefs', () => ({ getPrefs: async () => ({ locale: 'en', currency: 'USD' }) }));

const { default: HomePage } = await import('./page');

const fixture = movers7 as Movers;
const top5 = (list: Movers['risers']) => list.slice(0, 5);

describe('Home page', () => {
  beforeEach(() => {
    api.getHealth.mockResolvedValue({ ok: true, price_date: '2026-12-15', published_at: null });
    api.getMovers.mockResolvedValue({ ...fixture, risers: top5(fixture.risers), fallers: top5(fixture.fallers) });
  });

  it('asks for the top 5 movers of the last 7 days', async () => {
    renderHome(await HomePage());
    expect(api.getMovers).toHaveBeenCalledWith({ window: 7, limit: 5 });
  });

  it('shows the price date from /health and 5 risers and 5 fallers', async () => {
    renderHome(await HomePage());
    expect(screen.getByText('Prices as of Dec 15, 2026')).toBeInTheDocument();
    const risers = within(screen.getByRole('region', { name: 'Top risers' })).getAllByRole('link');
    const fallers = within(screen.getByRole('region', { name: 'Top fallers' })).getAllByRole('link');
    expect(risers).toHaveLength(5);
    expect(fallers).toHaveLength(5);
    const first = fixture.risers[0]!;
    expect(risers[0]).toHaveTextContent(first.name);
    expect(risers[0]).toHaveTextContent(`$${first.market.toFixed(2)}`);
  });

  it('still shows the screen without the date line when /health fails', async () => {
    api.getHealth.mockRejectedValue(new Error('API 500 for /health'));
    renderHome(await HomePage());
    expect(screen.queryByText(/Prices as of/)).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Top risers' })).toBeInTheDocument();
  });

  it('lets a movers failure reach the error boundary (error.tsx)', async () => {
    api.getMovers.mockRejectedValue(new Error('API 500 for /movers'));
    await expect(HomePage()).rejects.toThrow('API 500 for /movers');
  });
});
