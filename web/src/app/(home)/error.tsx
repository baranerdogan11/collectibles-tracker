'use client';

import { HomeHeader } from '@/features/home/HomeHeader';
import { SearchEntry } from '@/features/home/SearchEntry';
import { ErrorState } from '@/components/ui/ErrorState';
import styles from './error.module.css';

type HomeErrorProps = {
  error: Error & { digest?: string };
  /** Asks the server for the page again (Next.js 16.3+). */
  retry: () => void;
  /** Re-renders without asking the server again: not useful here, the data is what failed. */
  reset: () => void;
};

// Shown when Home's data fails (API down, slow or answering 500). The title and the search entry stay,
// so the reader can still look a card up; the error message itself is never shown.
export default function HomeError({ retry }: HomeErrorProps) {
  return (
    <div className={styles.page}>
      <HomeHeader priceDate={null} />
      <SearchEntry />
      <ErrorState onRetry={retry} />
    </div>
  );
}
