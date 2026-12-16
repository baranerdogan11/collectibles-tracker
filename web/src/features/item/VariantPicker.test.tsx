import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import item from '@/lib/api/fixtures/item-pokemon_tcgp_542657.json';
import type { Item } from '@/lib/api/types';
import { VariantPicker } from './VariantPicker';
import { renderItem } from './renderItem';

const variants = (item as Item).variants;
const first = variants[0]!;

describe('VariantPicker', () => {
  it('links each variant to the same page with ?variant=, keeping the range', () => {
    renderItem(<VariantPicker itemId={item.item_id} variants={variants} activeId={first.variant_id} range="3m" />);
    const nav = screen.getByRole('navigation', { name: 'Version' });
    const normal = screen.getByRole('link', { name: 'Normal' });
    expect(nav).toContainElement(normal);
    expect(normal).toHaveAttribute('href', '/items/pokemon:tcgp:542657?variant=pokemon%3Atcgp%3A542657%3Anormal&range=3m');
    expect(screen.getByRole('link', { name: 'Reverse Holofoil' })).toHaveAttribute('aria-current', 'page');
    expect(normal).not.toHaveAttribute('aria-current');
  });

  it('names a variant without a name by its place, never by its raw id', () => {
    renderItem(<VariantPicker itemId="x" variants={[first, { ...first, variant_id: 'x:2', variant: null }]} activeId="x:2" range="1y" />);
    expect(screen.getByRole('link', { name: 'Version 2' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows nothing to pick when there is only one variant', () => {
    renderItem(<VariantPicker itemId="x" variants={variants.slice(0, 1)} activeId={first.variant_id} range="1y" />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
