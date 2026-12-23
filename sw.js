// Keeps the app itself on the phone, so it starts without a connection.
// Raise VERSION with every release, otherwise installed apps keep the old files.
const VERSION = 'v2';
const CACHE = `angel-logbuch-${VERSION}`;
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/backup.js', 'js/db.js', 'js/dom.js', 'js/form.js', 'js/logic.js',
  'js/map.js', 'js/photo.js', 'js/ruler.js', 'js/screens.js', 'js/sync.js', 'js/weather.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'fonts/barlow-400.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-700.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  // Other apps on the same github.io domain share this storage, so only delete our own caches.
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('angel-logbuch-') && k !== CACHE).map((k) => caches.delete(k)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return; // weather and map tiles
  event.respondWith(caches.open(CACHE)
    .then((c) => c.match(request, { ignoreSearch: true }))
    .then((hit) => hit ?? fetch(request)));
});
