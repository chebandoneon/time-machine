/* TIME MACHINE service worker. Generated at build time: PRECACHE and VERSION are filled in by vite.config.ts. */
const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const SHELL = `tm-shell-${VERSION}`;
const DATA = "tm-data";
const IMAGES = "tm-images";
const MAX_IMAGES = 200;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("tm-shell-") && key !== SHELL) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // App pages: network first (to pick up new releases), cached shell when offline.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(async () => (await caches.match(req)) || (await caches.match("./index.html")) || (await caches.match("./"))));
    return;
  }

  if (url.origin === self.location.origin) {
    // Curated records: stale-while-revalidate, so the app opens offline and refreshes in the background.
    if (url.pathname.includes("/data/") && url.pathname.endsWith(".json")) {
      event.respondWith((async () => {
        const cache = await caches.open(DATA);
        const cached = await cache.match(req);
        const network = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; });
        if (cached) { event.waitUntil(network.catch(() => {})); return cached; }
        return network;
      })());
      return;
    }
    // Hashed build assets and icons: cache first.
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  // Wikimedia images the user has already seen: cache first, bounded. (Map tiles are not stored:
  // tile providers' usage policies restrict offline caching, so the browser's normal HTTP cache applies.)
  if (url.hostname === "upload.wikimedia.org") {
    event.respondWith(caches.open(IMAGES).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === "opaque") { cache.put(req, res.clone()); trim(IMAGES, MAX_IMAGES); }
      return res;
    }));
  }
});
