// Keeps a copy of the app on the device so it opens with no connection.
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
  // Online: always the latest files, and the saved copy is refreshed with them.
  // Offline: the saved copy, so every screen still opens.
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })
        .then((hit) => hit || (event.request.mode === 'navigate' ? caches.match('./') : Response.error()))),
  );
});

// New-brief alerts, sent by the notify-brief function. They carry a first name and the piece only.
self.addEventListener('push', (event) => {
  let msg = { title: 'New brief', body: '', url: './' };
  try { msg = { ...msg, ...event.data.json() }; } catch { /* a plain alert */ }
  event.waitUntil(self.registration.showNotification(msg.title, { body: msg.body, icon: 'img/icon-192.png', badge: 'img/icon-192.png', data: { url: msg.url }, tag: msg.url }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './', self.location.href).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (open) return open.focus().then(() => open.navigate(url));
    return self.clients.openWindow(url);
  }));
});
