'use client';

import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import styles from './InstallCard.module.css';
import { getInstallState, getServerInstallState, promptInstall, subscribeToInstall } from './installPrompt';

type Platform = 'menu' | 'ios' | 'installed';

/** Where the app runs right now. Read from the browser, so the server (which has no browser) always says 'menu'. */
function readPlatform(): Platform {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true) return 'installed';
  // Safari has navigator.standalone (on Mac too); a touch screen tells iPhone and iPad apart. It has no install prompt.
  if ('standalone' in nav && navigator.maxTouchPoints > 0) return 'ios';
  return 'menu';
}

function subscribeToDisplayMode(onChange: () => void) {
  const query = window.matchMedia?.('(display-mode: standalone)');
  query?.addEventListener?.('change', onChange);
  return () => query?.removeEventListener?.('change', onChange);
}

/**
 * "Install the app": a button where the browser offers installing, a how-to on iPhone and iPad, and a pointer to
 * the browser menu everywhere else. No button is ever shown that cannot do anything.
 */
export function InstallCard() {
  const t = useTranslations('settings.install');
  // useSyncExternalStore: the server's HTML and the browser's first render both use 'menu', then the browser's
  // real answer replaces it, so React never sees two different pages.
  const platform = useSyncExternalStore(subscribeToDisplayMode, readPlatform, () => 'menu' as const);
  const { canPrompt, installed } = useSyncExternalStore(subscribeToInstall, getInstallState, getServerInstallState);

  const mode = installed || platform === 'installed' ? 'installed' : canPrompt ? 'prompt' : platform;

  return (
    <GlassCard as="section" aria-labelledby="install-title" className={styles.card}>
      <h2 id="install-title" className={styles.title}>
        {t('title')}
      </h2>
      {mode === 'installed' ? (
        <p className={styles.body}>{t('installed')}</p>
      ) : (
        <>
          <p className={styles.body}>{t('body')}</p>
          {mode === 'prompt' && <Button onClick={() => void promptInstall()}>{t('button')}</Button>}
          {mode === 'ios' && <p className={styles.hint}>{t('iosHint')}</p>}
          {mode === 'menu' && <p className={styles.hint}>{t('otherHint')}</p>}
        </>
      )}
    </GlassCard>
  );
}
