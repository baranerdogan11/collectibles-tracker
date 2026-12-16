import { screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { History } from '@/lib/api/types';
import boxHistory from '@/lib/api/fixtures/history-pokemon_tcgp_126048_normal.json';
import newHistory from '@/lib/api/fixtures/history-pokemon_tcgp_542657_normal.json';
import { PriceChart } from './PriceChart';
import { renderItem } from './renderItem';

// jsdom has no layout, so give the chart a size the way a browser would.
class FakeResizeObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    this.callback([{ target, contentRect: { width: 600, height: 240 } } as unknown as ResizeObserverEntry], this as never);
  }
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 600, height: 240, top: 0, left: 0, right: 600, bottom: 240, x: 0, y: 0, toJSON: () => ({}),
  });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 600 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 240 });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 600 });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 240 });
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const box = boxHistory as History;
const fresh = newHistory as History;

describe('PriceChart', () => {
  it('draws the three price zones and the typical line from the usual range', () => {
    const { container } = renderItem(<PriceChart history={box} showZones />);
    for (const zone of ['good', 'fair', 'pricey']) {
      expect(container.querySelectorAll(`[data-zone="${zone}"]`), zone).toHaveLength(1);
    }
    expect(container.querySelector('[data-typical]')).not.toBeNull();
    // The legend names the zones in words, not only in colour.
    expect(screen.getByText('Good deal')).toBeInTheDocument();
    expect(screen.getByText('Fair')).toBeInTheDocument();
    expect(screen.getByText('Pricey')).toBeInTheDocument();
  });

  it('leaves a gap where a day has no price, instead of dropping to zero', () => {
    const history: History = { ...box, start_date: '2026-12-01', prices: [100, 101, null, null, 103, 104], big_moves: [] };
    const { container } = renderItem(<PriceChart history={history} showZones />);
    const line = container.querySelector('.recharts-line-curve');
    expect(line).not.toBeNull();
    // Two separate pieces: the path starts a new segment ("M") after the gap.
    expect(line!.getAttribute('d')!.match(/M/g)).toHaveLength(2);
  });

  it('shows a lone priced day as a dot, since one point makes no line', () => {
    for (const prices of [[5], [null, 5, null], [4, 4, null, 5, null, 6, 6]]) {
      const history: History = { ...box, start_date: '2026-12-01', prices, big_moves: [] };
      const { container, unmount } = renderItem(<PriceChart history={history} showZones={false} />);
      expect(container.querySelectorAll('[data-lone-price]'), JSON.stringify(prices)).toHaveLength(1);
      unmount();
    }
  });

  it('still draws three zones (and a typical line) when the usual range is a single price', () => {
    const history: History = { ...box, usual_range: { low: 100, typical: 100, high: 100 }, start_date: '2026-12-01', prices: [90, 100, 110], big_moves: [] };
    const { container } = renderItem(<PriceChart history={history} showZones />);
    expect(container.querySelectorAll('[data-zone]')).toHaveLength(3);
    expect(container.querySelector('[data-typical]')).not.toBeNull();
  });

  it('marks big one-day moves with dots', () => {
    const history: History = { ...box, start_date: '2026-12-01', prices: [100, 130, 131], big_moves: ['2026-12-02'] };
    const { container } = renderItem(<PriceChart history={history} showZones />);
    expect(container.querySelectorAll('[data-big-move]')).toHaveLength(1);
  });

  it('draws no zones for an item too new to read', () => {
    const { container } = renderItem(<PriceChart history={fresh} showZones={false} />);
    expect(container.querySelector('.recharts-line-curve')).not.toBeNull();
    expect(container.querySelectorAll('[data-zone]')).toHaveLength(0);
    expect(screen.queryByText('Good deal')).not.toBeInTheDocument();
  });

  it('says so when the range has no prices', () => {
    renderItem(<PriceChart history={{ ...box, prices: [null, null] }} showZones />);
    expect(screen.getByText('No prices in this time range yet.')).toBeInTheDocument();
  });

  it('describes the chart for screen readers in the reader’s language and money', () => {
    renderItem(
      <PriceChart history={{ ...box, start_date: '2026-12-01', prices: [100, 200], big_moves: [] }} showZones={false} />,
      { locale: 'tr' },
    );
    expect(screen.getByRole('img', { name: /1 Ara 2026 ile 2 Ara 2026 arası fiyat grafiği\. En düşük \$100,00, en yüksek \$200,00\./ })).toBeInTheDocument();
  });
});
