/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core';

import { ExpirationPlugin } from 'workbox-expiration';

import { precacheAndRoute, cleanupOutdatedCaches, type PrecacheEntry } from 'workbox-precaching';

import { registerRoute, NavigationRoute } from 'workbox-routing';

import { CacheFirst, StaleWhileRevalidate, NetworkOnly } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] };

// Claim clients immediately

clientsClaim();

// Cleanup old caches

cleanupOutdatedCaches();

// Precache and route based on manifest

precacheAndRoute(self.__WB_MANIFEST);

// --- Custom Sync Logic ---

/**



 * Processes the sync queue from IndexedDB.



 * This can be called from the 'sync' event or regular main-thread logic.



 */

async function processSyncQueue() {
  // We'll dynamic import to avoid issues with SSR/bundling if needed,

  // but in a SW context we can just import.

  const { processSyncQueue: processQueue } = await import('./lib/sync');

  await processQueue();
}

interface SyncEventShape extends Event {
  tag: string;

  waitUntil(promise: Promise<unknown>): void;
}

self.addEventListener('sync', ((event: Event) => {
  const syncEvent = event as SyncEventShape;

  if (syncEvent.tag === 'comet-sync') {
    syncEvent.waitUntil(processSyncQueue());
  }
}) as EventListener);

// --- Runtime Caching ---

// Offline Page

registerRoute(
  /\/offline\.html$/i,

  new CacheFirst({
    cacheName: 'offline-page',
  }),
);

// Google Fonts

registerRoute(
  /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,

  new CacheFirst({
    cacheName: 'google-fonts',

    plugins: [
      new ExpirationPlugin({
        maxEntries: 4,

        maxAgeSeconds: 365 * 24 * 60 * 60, // 1 year
      }),
    ],
  }),
);

// Static Assets

registerRoute(
  /\.(?:eot|otf|ttc|ttf|woff|woff2|font.css)$/i,

  new StaleWhileRevalidate({
    cacheName: 'static-font-assets',

    plugins: [new ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 7 * 24 * 60 * 60 })],
  }),
);

registerRoute(
  /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,

  new StaleWhileRevalidate({
    cacheName: 'static-image-assets',

    plugins: [new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 24 * 60 * 60 })],
  }),
);

// Next.js Images

registerRoute(
  /\/_next\/image\?url=.+/i,

  new StaleWhileRevalidate({
    cacheName: 'next-image',

    plugins: [new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 24 * 60 * 60 })],
  }),
);

// API Routes

registerRoute(
  /\/api\/auth\/.*$/i,

  new NetworkOnly(),
);

// Authenticated API responses (library, notifications, DMs, backup export,
// presigned download URLs) must never enter the shared HTTP cache: it is not
// user-scoped, survives sign-out, and would leak one account's data to the next
// user on a shared device. Offline reads use the user-scoped IndexedDB instead.
registerRoute(
  /\/api\/.*$/i,

  new NetworkOnly(),
);

// Offline navigation fallback: serve offline.html when a page navigation

// fails (no network AND no cached response). Registered before the catch-all.

registerRoute(
  new NavigationRoute(async ({ request }) => {
    try {
      // Never cache HTML: rendered pages contain per-user data. Offline reads
      // are served from the precached offline page only.
      return await fetch(request);
    } catch {
      const offline = await caches.match('/offline.html');

      if (offline) return offline;

      return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  }),
);

// Anything unmatched by the scoped rules above is fetched from the network
// only; there is no catch-all cache that could retain private responses.
registerRoute(/.*/i, new NetworkOnly());

// Handle SKIP_WAITING

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
