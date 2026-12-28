// Network first, so updates always show; the last good copy is used when offline.
const CACHE = 'ambag-v6';
const CORE = ['./', 'style.css', 'icon.svg', 'js/app.js', 'js/split.js', 'js/parse.js', 'js/scan.js', 'js/store.js', 'js/image.js', 'js/motion.js', 'js/native.js',
  'fonts/archivo.woff2', 'fonts/archivo-ext.woff2', 'fonts/mono.woff2', 'fonts/mono-ext.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('ambag-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const store = res => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return res; };
  // The OCR engine is large and pinned to a version: cache first.
  if (e.request.url.includes('/vendor/')) return e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(store)));
  e.respondWith(fetch(e.request).then(store).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || Response.error())));
});
