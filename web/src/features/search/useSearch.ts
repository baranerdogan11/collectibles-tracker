'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { searchItems } from '@/lib/api/client';
import type { SearchResult } from '@/lib/api/types';

/** The API needs at least this many characters. */
export const MIN_CHARS = 2;

/** Wait this long after the last key before asking the API, so typing "charizard" sends one request, not nine. */
export const SEARCH_DELAY_MS = 250;

export type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; words: string }
  | { status: 'done'; words: string; results: SearchResult[] }
  | { status: 'error'; words: string };

/** "  chari " → "chari". */
export function searchWords(text: string): string {
  return text.trim();
}

/**
 * Asks the API for `text`, SEARCH_DELAY_MS after it stops changing (straight away for the first words, which come
 * from the URL). An answer for words that are no longer in the box is thrown away, so a slow old answer can never
 * replace a newer one. `onSettled(words)` runs whenever the box settles, for keeping the URL in step.
 */
export function useSearch(text: string, onSettled: (words: string) => void) {
  const words = searchWords(text);
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  const skipDelay = useRef(words.length >= MIN_CHARS); // the page opened with words in the URL
  const settled = useRef(onSettled);
  useEffect(() => {
    settled.current = onSettled;
  });

  useEffect(() => {
    let stale = false;
    const delay = skipDelay.current ? 0 : SEARCH_DELAY_MS;
    skipDelay.current = false;
    const timer = setTimeout(async () => {
      settled.current(words);
      if (words.length < MIN_CHARS) {
        setState({ status: 'idle' });
        return;
      }
      setState({ status: 'loading', words });
      try {
        const { results } = await searchItems(words);
        if (!stale) setState({ status: 'done', words, results });
      } catch {
        if (!stale) setState({ status: 'error', words });
      }
    }, delay);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [words, attempt]);

  const retry = useCallback(() => {
    skipDelay.current = true;
    setAttempt((n) => n + 1);
  }, []);

  // Fewer than 2 characters never shows an old answer, even before the delay runs out.
  return { state: words.length < MIN_CHARS ? ({ status: 'idle' } as const) : state, retry };
}
