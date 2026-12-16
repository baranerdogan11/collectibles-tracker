import type { ReactNode } from 'react';
import { Backdrop } from './Backdrop';
import { NavBar } from './NavBar';
import styles from './AppShell.module.css';

/** The frame around every screen: background, navigation and the main content area. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <Backdrop />
      <NavBar />
      <main id="main" className={styles.main}>
        {children}
      </main>
    </>
  );
}
