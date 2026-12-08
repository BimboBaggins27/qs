/* QS previous version (v0) offline cache. It serves only the files of this folder and only looks after its own
   "qs-v0-" caches, so it never touches the cache of the current QS one folder up. */
const CACHE = "qs-v0-2026-12-08-a";
const SHELL = ["./", "index.html", "styles.css", "app.js", "calc.js", "rates.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
const SCOPE = new URL(self.registration.scope);
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("qs-v0-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
