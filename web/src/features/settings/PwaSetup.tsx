'use client';

import { useEffect } from 'react';
import { listenForInstallPrompt } from './installPrompt';

/** Changes with every deploy (next.config.ts), so the browser installs that deploy's service worker. */
const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev';

/**
 * Install-as-app plumbing, mounted once in the root layout. Renders nothing.
 * - Catches the browser's install offer on whatever screen opens first (see installPrompt.ts).
 * - Production builds: turns on the service worker (public/sw.js).
 * - Development: removes any worker left over from a local production run, so `next dev` never serves old files.
 */
export function PwaSetup() {
  useEffect(() => listenForInstallPrompt(), []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((r) => r.unregister()))
        .catch(() => {});
      return;
    }
    // updateViaCache 'none': the browser always asks the server for sw.js instead of trusting its HTTP cache.
    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(APP_VERSION)}`, { scope: '/', updateViaCache: 'none' })
      .catch(() => {
        // No worker (private mode, blocked by the browser): the app still works, just without the offline page.
      });
  }, []);

  return null;
}
