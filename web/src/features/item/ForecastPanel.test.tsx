import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ForecastPanel } from './ForecastPanel';
import { moneyFor, renderItem } from './renderItem';

describe('ForecastPanel', () => {
  it('shows a locked Pro panel while the forecast is paid', () => {
    renderItem(<ForecastPanel forecast={{ variant_id: 'x', locked: true }} money={moneyFor()} />);
    expect(screen.getByRole('heading', { name: '30/90-day forecast' })).toBeInTheDocument();
    expect(screen.getByText('Pro')).toBeInTheDocument();
  });

  it('shows the locked panel in Turkish', () => {
    renderItem(<ForecastPanel forecast={{ variant_id: 'x', locked: true }} money={moneyFor('tr')} />, { locale: 'tr' });
    expect(screen.getByRole('heading', { name: '30/90 günlük tahmin' })).toBeInTheDocument();
  });

  it('shows each horizon once unlocked', () => {
    renderItem(
      <ForecastPanel
        forecast={{
          variant_id: 'x',
          locked: false,
          horizons: [
            { horizon: 30, date: '2027-01-14', status: 'ok', price_p10: 900, price_p50: 1000, price_p90: 1100 },
            { horizon: 90, date: '2027-03-15', status: 'not_enough_signal', price_p10: null, price_p50: null, price_p90: null },
          ],
        }}
        money={moneyFor()}
      />,
    );
    expect(screen.getByText('Most likely $1,000.00')).toBeInTheDocument();
    expect(screen.getByText('Probably between $900.00 and $1,100.00')).toBeInTheDocument();
    expect(screen.getByText('Not enough signal to forecast this far.')).toBeInTheDocument();
  });

  it('says there is not enough signal when an unlocked forecast has no horizons', () => {
    renderItem(<ForecastPanel forecast={{ variant_id: 'x', locked: false, horizons: [] }} money={moneyFor()} />);
    expect(screen.getByText('Not enough signal to forecast this far.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('says so when the forecast could not be loaded', () => {
    renderItem(<ForecastPanel forecast={null} money={moneyFor()} />);
    expect(screen.getByText('The forecast couldn’t be loaded right now.')).toBeInTheDocument();
  });
});
