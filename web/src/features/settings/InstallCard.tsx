'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import styles from './InstallCard.module.css';

/** Chrome, Edge and Samsung Internet fire this when the app can be installed. Not in TypeScript's DOM types yet. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type Platform = 'menu' | 'ios' | 'installed';

/** Where the app runs right now. Read from the browser, so the server (which has no browser) always says 'menu'. */
function readPlatform(): Platform {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true) return 'installed';
  // Only Safari on iPhone and iPad has navigator.standalone. It never fires the install prompt.
  if ('standalone' in nav) return 'ios';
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
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    function onPrompt(event: Event) {
      event.preventDefault(); // keep Chrome's own mini bar away; the button below opens the same dialog
      setPromptEvent(event as InstallPromptEvent);
    }
    function onInstalled() {
      setPromptEvent(null);
      setJustInstalled(true);
    }
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    setPromptEvent(null); // a prompt event works only once
    if (outcome === 'accepted') setJustInstalled(true);
  }

  const mode = justInstalled || platform === 'installed' ? 'installed' : promptEvent ? 'prompt' : platform;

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
          {mode === 'prompt' && <Button onClick={install}>{t('button')}</Button>}
          {mode === 'ios' && <p className={styles.hint}>{t('iosHint')}</p>}
          {mode === 'menu' && <p className={styles.hint}>{t('otherHint')}</p>}
        </>
      )}
    </GlassCard>
  );
}
