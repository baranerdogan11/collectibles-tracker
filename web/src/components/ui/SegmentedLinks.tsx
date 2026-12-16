import Link from 'next/link';
import styles from './SegmentedLinks.module.css';

type SegmentedLinksProps = {
  /** Read by screen readers as the name of this group (e.g. "Window"). */
  label: string;
  options: { label: string; href: string; active: boolean }[];
};

/**
 * Tabs that are links, so the choice lives in the URL (shareable, survives reload). Switching tabs
 * replaces the history entry, so Back leaves the screen instead of stepping through every tab.
 */
export function SegmentedLinks({ label, options }: SegmentedLinksProps) {
  return (
    <nav aria-label={label} className={styles.group}>
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          className={styles.option}
          aria-current={option.active ? 'page' : undefined}
          replace
          scroll={false}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
