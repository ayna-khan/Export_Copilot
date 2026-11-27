// Minimal offline shell: cache the app shell and last-seen GET API responses (low-connectivity tolerance).
const SHELL = 'ec-shell-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/icon.svg', '/manifest.webmanifest']))); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.url.includes('/api/run/stream') || req.url.includes('/api/me') || req.url.includes('/api/passport') || req.headers.has('X-Factory-Profile') || req.headers.has('Authorization')) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && (req.mode === 'navigate' || req.url.includes('/assets/') || req.url.includes('/api/'))) {
      const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy));
    }
    return res;
  }).catch(() => caches.match(req).then((m) => m || caches.match('/'))));
});
