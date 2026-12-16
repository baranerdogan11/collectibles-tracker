import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import { SearchScreen } from '@/features/search/SearchScreen';
import styles from './page.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('search');
  return { title: t('page.title') };
}

// The browser does the searching (SearchScreen), the one screen that calls the API itself. The words live in
// the URL (`/search?q=charizard`), read in the browser, so a shared link or Back shows the same search.
// Suspense: reading the URL in the browser needs a stand-in for the moment before the page wakes up.
export default async function SearchPage() {
  const t = await getTranslations('search');
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('page.title')}</h1>
      <Suspense fallback={<Skeleton height="var(--touch-target)" />}>
        <SearchScreen />
      </Suspense>
    </div>
  );
}
