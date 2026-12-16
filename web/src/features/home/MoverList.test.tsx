import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MoverList } from './MoverList';
import type { MoverRow } from './moverRow';
import { renderHome } from './renderHome';

const row = (n: number, change: number): MoverRow => ({
  key: `v${n}`,
  href: `/items/i${n}?variant=v${n}`,
  imageUrl: null,
  name: `Card ${n}`,
  subtitle: `Set ${n} · Normal`,
  price: `$${n}.00`,
  change,
});

describe('MoverList', () => {
  it('shows a titled list of rows, each a link to its item', () => {
    renderHome(<MoverList title="Top risers" rows={[row(1, 0.5), row(2, 0.25)]} />);
    const section = screen.getByRole('region', { name: 'Top risers' });
    const items = within(section).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    const first = within(items[0]!).getByRole('link');
    expect(first).toHaveAttribute('href', '/items/i1?variant=v1');
    expect(first).toHaveTextContent('Card 1');
    expect(first).toHaveTextContent('Set 1 · Normal');
    expect(first).toHaveTextContent('$1.00');
    expect(first).toHaveTextContent('+50.0%');
  });

  it('says so when the list is empty', () => {
    renderHome(<MoverList title="Top fallers" rows={[]} />);
    const section = screen.getByRole('region', { name: 'Top fallers' });
    expect(within(section).queryByRole('list')).not.toBeInTheDocument();
    expect(section).toHaveTextContent('No big moves this week.');
  });
});
