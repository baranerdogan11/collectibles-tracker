import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { ItemRow } from './ItemRow';

describe('ItemRow', () => {
  it('renders a link with name, subtitle, price and change', () => {
    renderWithIntl(
      <ItemRow
        href="/items/123?variant=9"
        imageUrl={null}
        kind="single"
        name="Charizard ex"
        subtitle="Obsidian Flames · 125/197"
        price="$812.00"
        change={0.042}
      />,
    );
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/items/123?variant=9');
    expect(link).toHaveTextContent('Charizard ex');
    expect(link).toHaveTextContent('Obsidian Flames · 125/197');
    expect(link).toHaveTextContent('$812.00');
    expect(link).toHaveTextContent('+4.2%');
  });

  it('leaves the change line out when the list has no change to show (Search)', () => {
    renderWithIntl(
      <ItemRow href="/items/1" imageUrl={null} name="Charizard" subtitle="Skyridge" price="$2,999.99" />,
    );
    expect(screen.getByRole('link')).not.toHaveTextContent('—');
  });
});
