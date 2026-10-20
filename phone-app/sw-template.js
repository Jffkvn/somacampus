/*
 * SomaCampus service worker: lets the installed app open without signal.
 * Built by phone-app/vite-plugin.ts, which fills in __BUILD_ID__ and __PRECACHE__.
 *
 * Kept on the phone: the app's own files only (the page, scripts, styles, icons).
 * Never kept: school data. Requests to the school's database go to another
 * address and are not touched here, so nothing is shown as current when it is not.
 */
const VERSION = '__BUILD_ID__';
const SHELL = 'somacampus-shell-' + VERSION;
const PAGES = 'somacampus-pages-' + VERSION;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  // The new version waits until the person taps "Refresh", so nothing reloads under them.
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('somacampus-') && k !== SHELL && k !== PAGES)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: always ask the server first; without signal, open the app this version shipped with.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match('/index.html', { cacheName: SHELL })) || Response.error()),
    );
    return;
  }

  // Built files (fingerprinted, never change) and SomaCampus logos: keep each one after first use.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/brand/')) {
    event.respondWith(
      (async () => {
        const hit = await caches.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(PAGES);
          await cache.put(request, response.clone());
        }
        return response;
      })(),
    );
  }
});
