import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import enCommon from '../../../messages/en/common.json';
import enSearch from '../../../messages/en/search.json';
import trCommon from '../../../messages/tr/common.json';
import trSearch from '../../../messages/tr/search.json';
import { ApiError } from '@/lib/api/client';
import charizardFixture from '@/lib/api/fixtures/search-charizard.json';
import type { SearchResponse } from '@/lib/api/types';
import type { Locale } from '@/lib/locales';
import { SEARCH_DELAY_MS, SearchScreen } from './SearchScreen';

// Only searchItems is faked; ApiError stays the real class so the screen can recognise it.
const searchItems = vi.hoisted(() => vi.fn<(q: string, limit?: number) => Promise<SearchResponse>>());
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  searchItems,
}));

// JSON imports widen `kind` to string; the fixture is a real API answer.
const charizard = charizardFixture as SearchResponse;

// The screen reads `?q=` from the address bar; in tests that is jsdom's own location.
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

const MESSAGES = {
  en: { common: enCommon, search: enSearch },
  tr: { common: trCommon, search: trSearch },
} as const;

function renderScreen(ui: ReactElement, locale: Locale = 'en') {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper });
}

const found = (results: SearchResponse['results'], query = 'q'): SearchResponse => ({ query, results });

/** Lets timers run and pending promises settle, as the browser would. */
async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

// user-event's typing never finishes under Vitest's fake timers, so keys are typed as change events.
const user = {
  /** Types `text` after what is already in the box, one key every 20 ms (faster than the search delay); the clock stops at the last key. */
  async type(box: HTMLElement, text: string) {
    for (const [i, key] of [...text].entries()) {
      if (i > 0) await wait(20);
      fireEvent.change(box, { target: { value: (box as HTMLInputElement).value + key } });
    }
  },
  async clear(box: HTMLElement) {
    fireEvent.change(box, { target: { value: '' } });
  },
  async click(element: HTMLElement) {
    fireEvent.click(element);
  },
};

function setup(initialQuery = '', locale: Locale = 'en') {
  window.history.replaceState(null, '', initialQuery ? `/search?q=${encodeURIComponent(initialQuery)}` : '/search');
  renderScreen(<SearchScreen />, locale);
  const box = screen.getByRole('searchbox', { name: locale === 'en' ? 'Search cards and sealed products' : 'Kart ve kapalı ürün ara' });
  return { box };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  searchItems.mockReset();
  searchItems.mockResolvedValue(found(charizard.results, 'charizard'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SearchScreen', () => {
  it('does not ask the API for fewer than 2 characters and shows a hint', async () => {
    const { box } = setup();
    await user.type(box, 'c');
    await wait(1000);
    expect(searchItems).not.toHaveBeenCalled();
    expect(screen.getByText('Type at least 2 letters to search.')).toBeInTheDocument();

    await user.clear(box);
    await user.type(box, '  c  ');
    await wait(1000);
    expect(searchItems).not.toHaveBeenCalled();
  });

  it('asks once, 250 ms after the last key, with the trimmed words', async () => {
    const { box } = setup();
    await user.type(box, ' chari');
    await wait(SEARCH_DELAY_MS - 1);
    expect(searchItems).not.toHaveBeenCalled();
    await wait(1);
    expect(searchItems).toHaveBeenCalledTimes(1);
    expect(searchItems).toHaveBeenCalledWith('chari');
  });

  it('shows each result as a row with set, number, variant and money, linking to the item', async () => {
    const { box } = setup();
    await user.type(box, 'charizard');
    await wait(SEARCH_DELAY_MS);

    const list = screen.getByRole('list', { name: 'Search results' });
    const rows = within(list).getAllByRole('link');
    expect(rows).toHaveLength(charizard.results.length);
    const first = rows[0]!;
    expect(first).toHaveTextContent('Charizard');
    expect(first).toHaveTextContent('Skyridge · 146/144 · Reverse Holofoil');
    expect(first).toHaveTextContent('$2,999.99');
    expect(first).not.toHaveTextContent('—'); // search answers carry no price change
    expect(first).toHaveAttribute(
      'href',
      '/items/pokemon%3Atcgp%3A84186?variant=pokemon%3Atcgp%3A84186%3Areverse-holofoil',
    );
    // One short line for screen readers, not the whole list.
    expect(screen.getByRole('status')).toHaveTextContent(`${charizard.results.length} matches`);
    expect(screen.getByRole('status')).not.toHaveTextContent('Skyridge');
  });

  it('leaves out set, number and variant when the API has none', async () => {
    searchItems.mockResolvedValue(
      found([{ ...charizard.results[0]!, set_name: null, number: null, variant: null, kind: 'sealed', name: 'Mystery Box' }]),
    );
    const { box } = setup();
    await user.type(box, 'mystery');
    await wait(SEARCH_DELAY_MS);
    const row = screen.getByRole('link', { name: /Mystery Box/ });
    expect(row).not.toHaveTextContent('·');
  });

  it('search shows error state on 500, and Try again asks again', async () => {
    searchItems.mockRejectedValueOnce(new ApiError(500, '/search?q=error500'));
    const { box } = setup();
    await user.type(box, 'error500');
    await wait(SEARCH_DELAY_MS);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Search isn’t working right now');
    expect(screen.queryByRole('list', { name: 'Search results' })).not.toBeInTheDocument();

    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    await wait(0);
    expect(searchItems).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Search results' })).toBeInTheDocument();
  });

  it('says “No matches for …” when nothing is found', async () => {
    searchItems.mockResolvedValue(found([], 'xyz'));
    const { box } = setup();
    await user.type(box, 'xyz');
    await wait(SEARCH_DELAY_MS);
    expect(screen.getByRole('heading', { name: 'No matches for “xyz”' })).toBeInTheDocument();
  });

  it('keeps the words in the URL so Back returns to the same results', async () => {
    const { box } = setup();
    await user.type(box, 'charizard');
    await wait(SEARCH_DELAY_MS);
    expect(window.location.pathname).toBe('/search');
    expect(window.location.search).toBe('?q=charizard');

    await user.clear(box);
    await wait(SEARCH_DELAY_MS);
    expect(window.location.search).toBe('');
  });

  it('searches straight away when the page opens with words in the URL', async () => {
    const { box } = setup('charizard');
    expect(box).toHaveValue('charizard');
    await wait(0);
    expect(searchItems).toHaveBeenCalledTimes(1);
    expect(searchItems).toHaveBeenCalledWith('charizard');
    expect(screen.getByRole('list', { name: 'Search results' })).toBeInTheDocument();
  });

  it('ignores a slow answer that arrives after a newer one', async () => {
    let answerOld: (value: SearchResponse) => void = () => {};
    searchItems
      .mockImplementationOnce(() => new Promise((resolve) => (answerOld = resolve)))
      .mockResolvedValueOnce(found([{ ...charizard.results[0]!, name: 'Newer answer' }]));
    const { box } = setup();
    await user.type(box, 'char');
    await wait(SEARCH_DELAY_MS);
    await user.type(box, 'izard');
    await wait(SEARCH_DELAY_MS);
    expect(screen.getByRole('link', { name: /Newer answer/ })).toBeInTheDocument();

    await act(async () => answerOld(found([{ ...charizard.results[0]!, name: 'Older answer' }])));
    expect(screen.queryByRole('link', { name: /Older answer/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Newer answer/ })).toBeInTheDocument();
  });

  it('speaks Turkish', async () => {
    searchItems.mockResolvedValue(found([], 'xyz'));
    const { box } = setup('', 'tr');
    expect(screen.getByText('Aramak için en az 2 harf yazın.')).toBeInTheDocument();
    await user.type(box, 'xyz');
    await wait(SEARCH_DELAY_MS);
    expect(screen.getByRole('heading', { name: '“xyz” için sonuç yok' })).toBeInTheDocument();
  });
});
