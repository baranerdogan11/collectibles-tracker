import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Mover } from '@/lib/api/types';
import sealed from '@/lib/api/fixtures/movers-7-sealed.json';
import { MoverList } from './MoverList';
import { renderMovers } from './renderMovers.test-utils';

const risers = sealed.risers as Mover[];
const usd = (value: number) => `$${value.toFixed(2)}`;

describe('MoverList', () => {
  it('shows up to 20 rows under its heading', () => {
    renderMovers(<MoverList direction="up" movers={risers} money={usd} />);
    const section = screen.getByRole('region', { name: 'Risers' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Risers' })).toBeInTheDocument();
    expect(within(section).getAllByRole('listitem')).toHaveLength(20);
  });

  it('caps a longer list at 20', () => {
    const many = [...risers, ...risers].map((m, i) => ({ ...m, variant_id: `${m.variant_id}-${i}` }));
    renderMovers(<MoverList direction="up" movers={many} money={usd} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(20);
  });

  it('links each row to its item page on the right variant, with set · variant, price and change', () => {
    renderMovers(<MoverList direction="up" movers={risers.slice(0, 1)} money={usd} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/items/pokemon%3Atcgp%3A616920?variant=pokemon%3Atcgp%3A616920%3Anormal');
    expect(link).toHaveTextContent('Victini ex/Miraidon ex Battle Decks [Set of 2]');
    expect(link).toHaveTextContent('Miscellaneous Cards & Products · Normal');
    expect(link).toHaveTextContent('$44.00');
    expect(link).toHaveTextContent('+76.0%');
  });

  it('leaves out a missing set or variant from the subtitle', () => {
    const first = risers[0]!;
    renderMovers(
      <MoverList
        direction="down"
        movers={[
          { ...first, variant_id: 'a', set_name: null, variant: 'Holofoil', change: -0.1 },
          { ...first, variant_id: 'b', set_name: 'Base Set', variant: null, change: -0.1 },
        ]}
        money={usd}
      />,
    );
    const [a, b] = screen.getAllByRole('link');
    expect(a).toHaveTextContent(/Holofoil/);
    expect(a).not.toHaveTextContent('·');
    expect(b).toHaveTextContent(/Base Set/);
    expect(b).not.toHaveTextContent('·');
  });

  it('says so when the list is empty', () => {
    renderMovers(<MoverList direction="down" movers={[]} money={usd} />);
    const section = screen.getByRole('region', { name: 'Fallers' });
    expect(within(section).getByText('No fallers right now')).toBeInTheDocument();
    expect(within(section).queryByRole('list')).not.toBeInTheDocument();
  });
});
