/* Keeps the camera working with no signal. The page itself is fetched fresh when online
   (so updates arrive) and falls back to the saved copy offline; fonts and the icon come from the cache. */
const CACHE = 'film-v1';
const FILES = ['./', 'index.html', 'fonts/fonts.css', 'fonts/archivo-latin.woff2', 'fonts/caveat-latin.woff2', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('film-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.url.startsWith(self.registration.scope + 'workout/')) return; // separate app with its own service worker
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put("./", copy)); } return res;
    }).catch(() => caches.match('./', {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(r => r || fetch(req)));
});
