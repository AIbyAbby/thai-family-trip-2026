const CACHE = 'thai-travel-v2-20261204-26';
const ASSETS = [
  './',
  './index.html',
  './rail-map.html',
  './style.css',
  './data.js',
  './app.js',
  './trip-map.js',
  './bangkok-rail.svg',
  './family-itinerary-2026.pdf',
  './manifest.webmanifest',
  './icon.svg',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './chula-food-guide.png',
  './chula-food-map.jpg',
  './chula-route-map.svg',
  './chatuchak-route-map.svg',
  './t21-pattaya-food-map.svg',
  './pattaya-walking-map.svg',
  './naklua-order-card.svg',
  './siam-route-map.svg',
  './massage-sukhumvit10-map.svg',
  './massage-pattaya-map.svg',
  './massage-hoteltranz-map.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('thai-travel-v2-') && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Network-First：有網路時優先抓取最新版並更新快取，離線時自動讀取本機快取
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      })
      .catch(async () => {
        const c = await caches.open(CACHE);
        const saved = await c.match(e.request);
        if (saved) return saved;
        return e.request.mode === 'navigate' ? (await c.match('./index.html')) : Response.error();
      })
  );
});
