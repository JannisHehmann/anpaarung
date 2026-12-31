// Hält alle Programmdateien auf dem Gerät vor, damit die App ohne Internet startet. Herdendaten laufen hier nicht durch.
const FASSUNG = "d11391dae0";
const DATEIEN = ["./", "index.html", "stil.css", "app.js", "teile.js", "daten.js", "kern.js", "planung.js", "mlp.js", "mlp_lesen.js", "xls.js", "herdenliste.js", "katalog.js", "sqlite.js", "abgleich.js", "manifest.webmanifest", "symbol-180.png", "symbol-192.png", "symbol-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open("anpaarung-" + FASSUNG).then(c => c.addAll(DATEIEN.map(d => new Request(d, {cache: "reload"})))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith("anpaarung-") && k !== "anpaarung-" + FASSUNG).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request.mode === "navigate" ? "index.html" : e.request, {ignoreSearch: true}).then(a => a || fetch(e.request)));
});
