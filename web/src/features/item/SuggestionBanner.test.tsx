import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SuggestionBanner } from './SuggestionBanner';
import { moneyFor, renderItem } from './renderItem';

describe('SuggestionBanner', () => {
  it('shows a locked Pro panel while the suggestion is paid', () => {
    renderItem(<SuggestionBanner suggestion={{ locked: true }} typical={1015.71} money={moneyFor()} />);
    expect(screen.getByRole('heading', { name: 'Suggestion' })).toBeInTheDocument();
    expect(screen.getByText('Pro')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the verdict in words once unlocked', () => {
    renderItem(
      <SuggestionBanner
        suggestion={{ suggestion: 'good_time_to_offer', offer_low: 950, line_suggestion: 'ENGLISH ONLY' }}
        typical={1015.71}
        money={moneyFor()}
      />,
    );
    expect(screen.getByText('Good time to offer')).toBeInTheDocument();
    expect(screen.getByText('A fair offer is around $950.00 to $1,015.71.')).toBeInTheDocument();
    expect(screen.queryByText('Pro')).not.toBeInTheDocument();
    expect(screen.queryByText('ENGLISH ONLY')).not.toBeInTheDocument();
  });

  it('says there is no suggestion when the model has none', () => {
    renderItem(
      <SuggestionBanner
        suggestion={{ suggestion: 'not_enough_data', offer_low: null, line_suggestion: null }}
        typical={null}
        money={moneyFor()}
      />,
    );
    expect(screen.getByText('Not enough history for a suggestion yet.')).toBeInTheDocument();
  });
});
