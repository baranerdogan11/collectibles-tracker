import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Reading } from '@/lib/api/types';
import { ReadingCard } from './ReadingCard';
import { moneyFor, renderItem } from './renderItem';

const reading = (position: number, trend: Reading['trend'] = 'steady'): Reading => ({
  usual_low: 995,
  typical: 1015.71,
  usual_high: 1035.58,
  position,
  trend,
  line_trend: 'ENGLISH ONLY trend',
  line_position: 'ENGLISH ONLY position',
  suggestion: { locked: true },
});

describe('ReadingCard', () => {
  it.each([
    [-0.2, 'Below its usual range', 'Olağan aralığının altında'],
    [0.2, 'Near the bottom of its usual range', 'Olağan aralığının alt kısmına yakın'],
    [0.5, 'In the middle of its usual range', 'Olağan aralığının ortasında'],
    [0.8, 'Near the top of its usual range', 'Olağan aralığının üst kısmına yakın'],
    [1.3, 'Above its usual range', 'Olağan aralığının üstünde'],
  ])('position %s reads “%s” in English and “%s” in Turkish', (position, en, tr) => {
    const { unmount } = renderItem(<ReadingCard reading={reading(position)} money={moneyFor('en')} />);
    expect(screen.getByText(en)).toBeInTheDocument();
    unmount();
    renderItem(<ReadingCard reading={reading(position)} money={moneyFor('tr')} />, { locale: 'tr' });
    expect(screen.getByText(tr)).toBeInTheDocument();
  });

  it('shows the trend and the usual range in the reader’s money, never the English API lines', () => {
    renderItem(<ReadingCard reading={reading(0.5, 'rising')} money={moneyFor('en')} />);
    expect(screen.getByText('Rising')).toBeInTheDocument();
    expect(screen.getByText('Usual 3-month range: $995.00 to $1,035.58')).toBeInTheDocument();
    expect(screen.getByText('Typical price: $1,015.71')).toBeInTheDocument();
    expect(screen.queryByText(/ENGLISH ONLY/)).not.toBeInTheDocument();
  });

  it('item without reading: says “Too new to call”', () => {
    renderItem(<ReadingCard reading={null} money={moneyFor('en')} />);
    expect(screen.getByText('Too new to call')).toBeInTheDocument();
    expect(screen.queryByText(/usual range/i)).not.toBeInTheDocument();
  });

  it('item without reading in Turkish', () => {
    renderItem(<ReadingCard reading={null} money={moneyFor('tr')} />, { locale: 'tr' });
    expect(screen.getByText('Yorum için çok yeni')).toBeInTheDocument();
  });
});
