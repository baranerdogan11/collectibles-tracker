'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '../ui/Icon';
import styles from './NavBar.module.css';

const ITEMS: { key: 'home' | 'search' | 'movers' | 'settings'; href: string; icon: IconName }[] = [
  { key: 'home', href: '/', icon: 'home' },
  { key: 'search', href: '/search', icon: 'search' },
  { key: 'movers', href: '/movers', icon: 'movers' },
  { key: 'settings', href: '/settings', icon: 'settings' },
];

export function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** Main navigation: bottom bar under 1024 px, side bar from 1024 px. */
export function NavBar() {
  const t = useTranslations('common');
  const pathname = usePathname() ?? '/';
  return (
    <nav aria-label={t('nav.label')} className={styles.nav}>
      <ul className={styles.list}>
        {ITEMS.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className={styles.link}
              aria-current={isActive(pathname, item.href) ? 'page' : undefined}
            >
              <Icon name={item.icon} size={22} />
              <span className={styles.label}>{t(`nav.${item.key}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
