import { useLocale, useTranslations } from 'next-intl';
import { formatChange } from '@/lib/format';
import { isLocale } from '@/lib/locales';
import { Icon } from './Icon';
import styles from './PriceChange.module.css';

type PriceChangeProps = { change: number | null; className?: string };

/** A price change with an arrow, coloured up/down, with a word for screen readers. */
export function PriceChange({ change, className }: PriceChangeProps) {
  const t = useTranslations('common');
  const raw = useLocale();
  const locale = isLocale(raw) ? raw : 'en';
  const direction = change === null || change === 0 ? null : change > 0 ? 'up' : 'down';
  const classes = [styles.change, direction && styles[direction], className].filter(Boolean).join(' ');
  return (
    <span className={classes}>
      {direction && <Icon name={direction === 'up' ? 'arrowUp' : 'arrowDown'} size={14} />}
      {direction && <span className="visually-hidden">{t(`change.${direction}`)}</span>}
      <span>{formatChange(change, locale)}</span>
    </span>
  );
}
