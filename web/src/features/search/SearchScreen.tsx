'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { SearchBox } from './SearchBox';
import { SearchResults } from './SearchResults';
import { useSearch } from './useSearch';
import styles from './SearchScreen.module.css';

export { SEARCH_DELAY_MS } from './useSearch';

const LOADING_ROWS = 4;

/** Puts the words in the address bar (`/search?q=charizard`) without a page load, so Back comes back to them. */
function keepInUrl(words: string) {
  const url = new URL(window.location.href);
  if (words) url.searchParams.set('q', words);
  else url.searchParams.delete('q');
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}

/**
 * The Search screen below its title: the box, then a hint, loading rows, results, "no matches" or an error.
 * The address bar is the memory: the box starts from `?q=`, and the words go back into it as the user types.
 */
export function SearchScreen() {
  const t = useTranslations('search');
  const tCommon = useTranslations('common');
  const urlWords = useSearchParams().get('q') ?? '';
  const [text, setText] = useState(urlWords);
  // The URL we last wrote, and the last URL we saw. When the URL changes to something we did not write
  // (Back/Forward, or the nav's plain /search link while already here), the box follows it.
  const [written, setWritten] = useState(urlWords);
  const [seen, setSeen] = useState(urlWords);
  if (urlWords !== seen) {
    setSeen(urlWords);
    if (urlWords !== written) {
      setWritten(urlWords);
      setText(urlWords);
    }
  }

  const onSettled = useCallback((words: string) => {
    setWritten(words);
    keepInUrl(words);
  }, []);
  const { state, retry } = useSearch(text, onSettled);

  return (
    <div className={styles.screen}>
      <SearchBox value={text} onChange={setText} />
      <div aria-live="polite">
        {state.status === 'idle' && <p className={styles.hint}>{t('box.hint')}</p>}

        {state.status === 'loading' && (
          <GlassCard padding="sm" aria-busy="true">
            <span className="visually-hidden">{tCommon('state.loading')}</span>
            {Array.from({ length: LOADING_ROWS }, (_, i) => (
              <div key={i} className={styles.loadingRow}>
                <Skeleton width={48} height={48} />
                <Skeleton height={16} />
              </div>
            ))}
          </GlassCard>
        )}

        {state.status === 'error' && <ErrorState title={t('error.title')} body={t('error.body')} onRetry={retry} />}

        {state.status === 'done' && state.results.length === 0 && (
          <EmptyState title={t('results.noMatchesTitle', { query: state.words })} body={t('results.noMatchesBody')} />
        )}

        {state.status === 'done' && state.results.length > 0 && (
          <GlassCard padding="sm">
            <SearchResults results={state.results} />
          </GlassCard>
        )}
      </div>
    </div>
  );
}
