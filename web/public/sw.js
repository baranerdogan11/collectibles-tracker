// Collectibles Tracker service worker: a small script the browser keeps running beside the app.
//
// What it does (and only this):
//   1. On install, stores the offline page, the build files (CSS/JS) that page needs, and the app icons.
//   2. Pages: always from the network, never stored (they hold prices that change daily). If the network fails,
//      it shows the stored offline page instead of the browser's "No internet" screen.
//   3. Build files under /_next/static/: stored on first use, then served from storage. Their names contain a
//      content hash, so a stored file never goes out of date; a new deploy simply uses new names.
//   Everything else, including every call to the price API (another site) and every form post, goes straight to
//   the network as if this worker did not exist.
//
// Versions: the app registers this file as /sw.js?v=<build id> (see ServiceWorkerRegister.tsx). Each deploy has a
// new id, so the browser installs a fresh worker, it stores that deploy's offline page and files, and on activate
// it deletes the previous deploy's caches.

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const SHELL_CACHE = `ct-shell-${VERSION}`;
const STATIC_CACHE = `ct-static-${VERSION}`;
const OFFLINE_URL = '/offline';
const ICONS = ['/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

async function precache() {
  const response = await fetch(OFFLINE_URL);
  if (!response.ok) throw new Error(`offline page answered ${response.status}`); // install fails; retried next visit
  const html = await response.clone().text();
  const shell = await caches.open(SHELL_CACHE);
  await shell.put(OFFLINE_URL, response);
  await shell.addAll(ICONS);
  // Every build file the offline page links to (its CSS and the JS that makes "Try again" work).
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
  const statics = await caches.open(STATIC_CACHE);
  await statics.addAll(files);
}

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
