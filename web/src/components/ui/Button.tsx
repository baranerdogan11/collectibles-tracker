import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

type Variant = { variant?: 'primary' | 'ghost' };

/** Without href: a real <button> (an action). With href: a link styled as a button (navigation). */
type ButtonProps =
  | (Variant & { href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
  | (Variant & { href: string } & AnchorHTMLAttributes<HTMLAnchorElement>);

export function Button(props: ButtonProps) {
  const { variant = 'primary', className, children } = props;
  const classes = [styles.button, styles[variant], className].filter(Boolean).join(' ');

  if (props.href !== undefined) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { variant: _v, className: _c, children: _ch, href, ...anchorProps } = props;
    return (
      <Link href={href} className={classes} {...anchorProps}>
        {children}
      </Link>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { variant: _v, className: _c, children: _ch, href: _h, type = 'button', ...buttonProps } = props;
  return (
    <button type={type} className={classes} {...buttonProps}>
      {children}
    </button>
  );
}
