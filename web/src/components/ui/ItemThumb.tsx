'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { Icon } from './Icon';
import styles from './ItemThumb.module.css';

type ItemThumbProps = {
  src: string | null;
  /** The item's name. Pass "" when the name is already next to the picture (lists). */
  alt: string;
  /** Picks the placeholder icon. Movers rows carry no kind, so they get a generic icon. */
  kind?: 'single' | 'sealed';
  size?: 48 | 96 | 240;
};

/** An item's picture, or a glass placeholder when there is none or it fails to load. */
export function ItemThumb({ src, alt, kind, size = 48 }: ItemThumbProps) {
  const t = useTranslations('common');
  // Remember which address failed, so a new src (e.g. another variant) gets a fresh try.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const box = { width: size, height: size };
  // An image can fail before React hydrates, when onError is not attached yet: check on mount too.
  const checkLoaded = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && src && img.complete && img.naturalWidth === 0) setFailedSrc(src);
    },
    [src],
  );

  if (!src || failedSrc === src) {
    const iconKind = kind ?? 'generic';
    return (
      <span
        className={styles.thumb}
        style={box}
        // alt="" means the picture is decorative (the row already says the name), so the placeholder is too.
        {...(alt ? { role: 'img', 'aria-label': t('thumb.noImageOf', { name: alt }) } : { 'aria-hidden': true })}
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
      <img
        ref={checkLoaded}
        src={src}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        onError={() => setFailedSrc(src)}
      />
    </span>
  );
}
