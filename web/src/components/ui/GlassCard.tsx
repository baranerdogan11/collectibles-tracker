import type { HTMLAttributes, ReactNode } from 'react';
import styles from './GlassCard.module.css';

type GlassCardProps = {
  as?: 'section' | 'article' | 'div';
  padding?: 'sm' | 'md' | 'lg';
  className?: string;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, 'className' | 'children'>;

/** The frosted glass panel every screen is built from. */
export function GlassCard({ as: Tag = 'div', padding = 'md', className, children, ...rest }: GlassCardProps) {
  const classes = [styles.card, styles[padding], className].filter(Boolean).join(' ');
  return (
    <Tag className={classes} {...rest}>
      {children}
    </Tag>
  );
}
