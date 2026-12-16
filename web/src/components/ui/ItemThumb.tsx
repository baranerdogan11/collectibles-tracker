'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { Icon } from './Icon';
import styles from './ItemThumb.module.css';

type ItemThumbProps = {
  src: string | null;
  alt: string;
  /** Picks the placeholder icon. Movers rows carry no kind, so they get a generic icon. */
  kind?: 'single' | 'sealed';
  size?: 48 | 96 | 240;
};

/** An item's picture, or a glass placeholder when there is none or it fails to load. */
export function ItemThumb({ src, alt, kind, size = 48 }: ItemThumbProps) {
  const t = useTranslations('common');
  const [broken, setBroken] = useState(false);
  const box = { width: size, height: size };
  // An image can fail before React hydrates, when onError has not been attached yet: check on mount too.
  const checkLoaded = useCallback((img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth === 0) setBroken(true);
  }, []);

  if (!src || broken) {
    const iconKind = kind ?? 'generic';
    return (
      <span
        className={styles.thumb}
        style={box}
        // alt="" means the picture is decorative (the row already says the name), so the placeholder is too.
        {...(alt ? { role: 'img', 'aria-label': t('thumb.noImage') } : { 'aria-hidden': true })}
        data-kind={iconKind}
      >
        <Icon name={iconKind} size={Math.round(size * 0.5)} />
      </span>
    );
  }

  return (
    <span className={styles.thumb} style={box}>
      {/* Plain <img>: pictures come from the TCGplayer CDN and are already sized. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={checkLoaded} src={src} alt={alt} width={size} height={size} loading="lazy" onError={() => setBroken(true)} />
    </span>
  );
}
