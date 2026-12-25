// Keeps the whole app on the phone so it opens instantly, even offline.
// Change VERSION with every release so phones pick up the new files together.
const VERSION = '16';
const FILES = ['./', 'app.css', 'js/app.js', 'js/ui.js', 'js/store.js', 'js/dates.js', 'js/config.js', 'js/common.js', 'js/parse.js', 'js/lists.js', 'js/dinners.js', 'js/photos.js', 'js/looks.js', 'js/us.js', 'js/calendar.js', 'js/todos.js', 'js/cats.js', 'js/backup.js', 'js/notify.js', 'js/weather.js', 'js/papers.js', 'js/pics.js', 'js/search.js', 'js/style.js', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
const CACHE = `ours-${VERSION}`;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ours-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});

// iPhones require every message to show something.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* shows the plain title */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Ours', {
    body: d.body || '', tag: d.tag || 'ours', icon: 'icons/192.png', badge: 'icons/192.png', data: { go: d.go || '' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { go } = e.notification.data || {};
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow(go ? `./?go=${go}` : './');
    await open.focus();
    open.postMessage({ go });
  })());
});
