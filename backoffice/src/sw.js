// Keeps the app itself on the device so it opens with no connection.
// The data copy lives in IndexedDB (js/cache.js); nothing from Supabase or the CDN is cached here.
// SHELL and VERSION are filled in by build.mjs.
const VERSION = 'dev';
const SHELL = [];
const CACHE = `aine-backoffice-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('aine-backoffice-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || fetch(event.request).catch(() => (
      event.request.mode === 'navigate' ? caches.match('./') : Response.error()
    ))),
  );
});
