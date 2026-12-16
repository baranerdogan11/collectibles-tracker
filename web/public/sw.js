// Collectibles Tracker service worker: a small script the browser keeps running beside the app.
//
// What it does (and only this):
//   1. On install, stores the offline page and the app icons.
//   2. Pages: always from the network, never stored (they hold prices that change daily). If the network fails,
//      it shows the stored offline page instead of the browser's "No internet" screen.
//   3. Build files under /_next/static/: stored on first use, then served from storage. Their names contain a
//      content hash, so a stored file never goes out of date; a new deploy simply uses new names.
//   Everything else, including every call to the price API (another site) and every form post, goes straight to
//   the network as if this worker did not exist.
//
// To ship a change to this file's behaviour, bump VERSION: the old caches are then deleted on activate.

const VERSION = 'v1';
const SHELL_CACHE = `ct-shell-${VERSION}`;
const STATIC_CACHE = `ct-static-${VERSION}`;
const OFFLINE_URL = '/offline';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const keep = [SHELL_CACHE, STATIC_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n.startsWith('ct-') && !keep.includes(n)).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request));
  }
});

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const stored = await cache.match(request);
  if (stored) return stored;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
