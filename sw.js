// Service worker : l'application fonctionne hors ligne une fois ouverte.
// Changez VERSION à chaque mise à jour du code pour forcer le rafraîchissement.
const VERSION = 'v1.3.4';
const CACHE = `carnet-location-${VERSION}`;
const FICHIERS = [
  "./",
  "css/app.css",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512-maskable.png",
  "icons/icon-512.png",
  "icons/icon.svg",
  "index.html",
  "js/app.js",
  "js/calc.js",
  "js/demo.js",
  "js/export.js",
  "js/files.js",
  "js/lib/fflate.js",
  "js/lib/preact-htm.js",
  "js/mail.js",
  "js/pdf/bail-modele.js",
  "js/pdf/bail.js",
  "js/pdf/common.js",
  "js/pdf/documents.js",
  "js/pdf/edl.js",
  "js/referentiel.js",
  "js/store.js",
  "js/sync.js",
  "js/ui.js",
  "js/util.js",
  "js/views/accueil.js",
  "js/views/bail.js",
  "js/views/comptable.js",
  "js/views/depenses.js",
  "js/views/dossier.js",
  "js/views/edl.js",
  "js/views/envoi.js",
  "js/views/loyers.js",
  "js/views/outils.js",
  "manifest.webmanifest",
  "vendor/fonts/barlow-condensed-latin-600-normal.woff2",
  "vendor/fonts/barlow-condensed-latin-700-normal.woff2",
  "vendor/fonts/schibsted-grotesk-latin-ext-wght-normal.woff2",
  "vendor/fonts/schibsted-grotesk-latin-wght-normal.woff2",
  "vendor/pdfmake/pdfmake.min.js",
  "vendor/pdfmake/vfs_fonts.js"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Même origine : réponse du cache tout de suite, mise à jour en arrière-plan.
// Les appels à l'API GitHub ne passent jamais par le cache.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const network = fetch(e.request).then((res) => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => cached);
    return cached || network;
  }));
});
