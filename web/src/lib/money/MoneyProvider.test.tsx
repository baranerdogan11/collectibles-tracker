import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Fx } from '@/lib/api/types';
import { MoneyProvider, useMoney } from './MoneyProvider';

const FX: Fx = { date: '2026-12-15', base: 'USD', rates: { USD: 1, GBP: 0.79, TRY: 34.6 } };

function Price({ usd }: { usd: number }) {
  const money = useMoney();
  return <span>{money(usd)}</span>;
}

describe('MoneyProvider', () => {
  it('formats prices in the reader’s currency and language', () => {
    render(
      <MoneyProvider currency="TRY" fx={FX} locale="tr">
        <Price usd={812} />
      </MoneyProvider>,
    );
    expect(screen.getByText('₺28.095,20')).toBeInTheDocument();
  });

  it('falls back to plain US dollars outside a provider', () => {
    render(<Price usd={812} />);
    expect(screen.getByText('$812.00')).toBeInTheDocument();
  });
});
