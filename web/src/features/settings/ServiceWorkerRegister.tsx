'use client';

import { useEffect } from 'react';

/**
 * Turns on the service worker (public/sw.js) once the page has loaded. Production builds only: in `next dev` a worker
 * would keep serving old files while you edit. Renders nothing. Mounted once, in the root layout.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    // updateViaCache 'none': the browser always asks the server for a new sw.js instead of trusting its HTTP cache.
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // No worker (private mode, blocked by the browser): the app still works, it just can't show the offline page.
    });
  }, []);
  return null;
}
