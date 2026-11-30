/*
 * Comet service worker.
 *
 * Hand-written instead of generated: @ducanh2912/next-pwa is webpack-only and
 * the app builds with Turbopack on Next 16, so no sw.js was ever emitted.
 *
 * Policy:
 *  - Never cache API responses or rendered HTML (they contain per-user data).
 *  - Handle top-level navigations only: network-first, offline page fallback.
 *  - Everything else goes straight to the network (the browser HTTP cache
 *    handles hashed assets). Intercepting Next's chunks previously stopped the
 *    App Router from hydrating on /library.
 */
const CACHE = 'comet-static-v1';
const OFFLINE_CACHE = 'offline-page';
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name !== CACHE && name !== OFFLINE_CACHE).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Only top-level navigations are handled. API calls and app assets pass
  // straight through: caching Next's hashed chunks/runtime here broke App
  // Router hydration (the library stayed on its loading screen, no requests).
  if (request.mode !== 'navigate') return;

  event.respondWith(
    fetch(request).catch(async () => {
      const offline = await caches.match(OFFLINE_URL);
      return (
        offline ||
        new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
      );
    }),
  );
});
