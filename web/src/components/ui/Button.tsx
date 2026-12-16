import Link from 'next/link';
import type { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

type ButtonProps = {
  variant?: 'primary' | 'ghost';
  /** Given an href, the button renders as a link (navigation is a link, actions are buttons). */
  href?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({ variant = 'primary', href, className, type = 'button', children, ...rest }: ButtonProps) {
  const classes = [styles.button, styles[variant], className].filter(Boolean).join(' ');
  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
