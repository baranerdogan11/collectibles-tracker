import type { ReactNode } from 'react';
import styles from './MoversGrid.module.css';

/** The two movers cards: stacked on phones, side by side from 1024 px. Shared by Home and its loading screen. */
export function MoversGrid({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <div className={styles.grid} aria-busy={busy || undefined}>
      {children}
    </div>
  );
}
