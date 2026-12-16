import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { SegmentedLinks } from './SegmentedLinks';

describe('SegmentedLinks', () => {
  it('marks the active link aria-current="page"', () => {
    renderWithIntl(
      <SegmentedLinks
        label="Window"
        options={[
          { label: '7 days', href: '/movers?window=7', active: true },
          { label: '30 days', href: '/movers?window=30', active: false },
        ]}
      />,
    );
    expect(screen.getByRole('navigation', { name: 'Window' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '7 days' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: '30 days' })).not.toHaveAttribute('aria-current');
  });
});
