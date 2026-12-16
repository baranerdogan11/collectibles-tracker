import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { LockedPanel } from './LockedPanel';

describe('LockedPanel', () => {
  it('has the Pro badge and its title', () => {
    renderWithIntl(<LockedPanel title="30/90-day forecast" />);
    expect(screen.getByRole('heading', { name: '30/90-day forecast' })).toBeInTheDocument();
    expect(screen.getByText('Pro')).toBeInTheDocument();
  });
});
