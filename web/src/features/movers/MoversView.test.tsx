import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Movers } from '@/lib/api/types';
import fixture from '@/lib/api/fixtures/movers-30-sealed.json';
import { MoversView } from './MoversView';
import { renderMovers } from './renderMovers.test-utils';

const movers = fixture as Movers;
const usd = (value: number) => `$${value.toFixed(2)}`;

describe('MoversView', () => {
  it('shows the title, the filters and both lists', () => {
    renderMovers(<MoversView window={30} kind="sealed" movers={movers} money={usd} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Movers' })).toBeInTheDocument();
    expect(screen.getByText(/over the last 30 days/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '30 days' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Sealed' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('region', { name: 'Risers' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Fallers' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(40);
  });

  it('shows empty states when nothing moved', () => {
    renderMovers(<MoversView window={7} kind="single" movers={{ ...movers, risers: [], fallers: [] }} money={usd} />);
    expect(screen.getByText('No risers right now')).toBeInTheDocument();
    expect(screen.getByText('No fallers right now')).toBeInTheDocument();
  });

  it('speaks Turkish', () => {
    renderMovers(<MoversView window={7} kind="all" movers={movers} money={usd} />, { locale: 'tr' });
    expect(screen.getByRole('heading', { level: 1, name: 'Hareketliler' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Yükselenler' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Düşenler' })).toBeInTheDocument();
  });
});
