const cacheName = "tap-peso-shell-v4";
const root = new URL("./", self.location);
const assets = [
  "./", "./manifest.webmanifest", "./assets/app.js", "./assets/ledger.js", "./assets/institutions.js",
  "./assets/styles.css", "./assets/violet-horizon.webp", "./assets/inter.woff2",
  "./assets/bodoni-italic.woff2", "./assets/icon-180.png", "./assets/icon-192.png",
  "./assets/icon-512.png"
];
const paths = new Set(assets.map(asset => new URL(asset, root).pathname));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith("tap-peso-shell-") && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== root.origin) return;
  const navigation = request.mode === "navigate" &&
    (url.pathname === root.pathname || url.pathname === new URL("index.html", root).pathname);
  if (!navigation && !paths.has(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key = navigation ? root.href : request;
    try {
      const response = await fetch(request);
      if (response.ok && !response.redirected) {
        try { await cache.put(key, response.clone()); } catch {}
      }
      return response;
    } catch {
      return await cache.match(key) ?? Response.error();
    }
  })());
});
