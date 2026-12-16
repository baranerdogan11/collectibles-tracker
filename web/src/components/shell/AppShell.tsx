import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Backdrop } from './Backdrop';
import { NavBar } from './NavBar';
import styles from './AppShell.module.css';

/** The frame around every screen: background, navigation and the main content area. */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('common');
  return (
    <>
      <a href="#main" className="skip-link">
        {t('nav.skipToContent')}
      </a>
      <Backdrop />
      <NavBar />
      <main id="main" className={styles.main}>
        {children}
      </main>
    </>
  );
}
