/* Hors-ligne : l'appli fonctionne sans réseau après une première visite.
   Change VERSION à chaque mise à jour des fichiers pour forcer le rafraîchissement. */
const VERSION = "learnjc-v20";
const FILES = ["./", "index.html", "cours.json", "calc.js", "fiches.js", "manifest.webmanifest", "news.json", "dci.json",
  "icon-192.png", "icon-512.png", "icon-180.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // Réseau d'abord (pour avoir les derniers cours et taux), cache si hors-ligne
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
