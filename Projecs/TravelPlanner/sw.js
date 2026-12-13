const CACHE_NAME = 'travel-plans-v47';
const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './planner.css',
  './planner.js',
  './assets/icons.js',
  './atlas.js',
  './atlas.css',
  './calendar.css',
  './calendar.js',
  './assets/flight.webp',
  './assets/drive.webp',
  './assets/rail.webp',
  './assets/valley.webp',
  './assets/alpine.webp',
  './assets/alpine-mobile.webp',
  './assets/guide-cover-west-sichuan.webp',
  './assets/kyoto.webp',
  './assets/dali.webp',
  './assets/iceland.webp',
  './assets/venice.webp',
  './assets/grass.webp'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith('travel-plans-v') && key !== CACHE_NAME).map(key => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const isHtmlRequest = request.mode === 'navigate' ||
    (request.headers.get('accept') || '').includes('text/html');

  if (isHtmlRequest) {
    event.respondWith(
      fetch(request)
        .then(response => {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, responseClone));
          return response;
        })
        .catch(() => caches.match(request).then(response => response || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request)
      .then(response => response || fetch(request))
  );
});
