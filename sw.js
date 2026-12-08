/* QS offline worker. It keeps the app's own files on the device so QS opens with no signal.
   Same-origin files under this folder only: it never fetches from anywhere else, and it never touches user data.
   On every publish change CACHE here AND the ?v= on the script and style tags in index.html to the same new value:
   the files are then replaced as one set, and a page that is open during the update cannot mix old and new files. */
const CACHE = "qs-app-2026-12-08-a";
const SHELL = [
  "./", "index.html", "styles.css", "manifest.webmanifest", "icon-192.png", "icon-512.png",
  "calc.js", "money.js", "records.js", "db.js", "demo.js", "ui.js", "core.js",
  "v-today.js", "v-quote.js", "v-claim.js", "v-slips.js", "v-money.js", "v-settings.js", "print.js", "app.js",
];
const SCOPE = new URL(self.registration.scope);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  // Old QS caches go. The previous version under v0/ keeps its own ("qs-v0-..."), and so does any other app on this origin.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("qs-") && !k.startsWith("qs-v0-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;   // not ours: the browser handles it
  const rest = url.pathname.slice(SCOPE.pathname.length);
  if (rest === "v0" || rest.startsWith("v0/")) return;                                    // the previous version has its own worker
  // The app's own files come from the cache. Anything else in this folder (the rough under rough/, for one) goes to the network untouched.
  e.respondWith(caches.open(CACHE).then((cache) => cache.match(req, { ignoreSearch: true })).then((hit) => hit || fetch(req)));
});
