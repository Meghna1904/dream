const SHELL = "between-worlds-shell-v1";
const STATIC = /^\/(?:_next\/static\/|moon\.svg$|apple-icon\.png$|icon-(?:192|512)\.png$|manifest\.webmanifest$)/;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.add("/")).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith("between-worlds-shell-") && name !== SHELL).map(name => caches.delete(name)))).then(() => self.clients.claim()));
});

self.addEventListener("message", event => {
  const assets = event.data?.assets;
  if (!Array.isArray(assets)) return;
  const local = assets.filter(asset => {
    if (typeof asset !== "string") return false;
    const url = new URL(asset, self.location.origin);
    return url.origin === self.location.origin && STATIC.test(url.pathname);
  });
  event.waitUntil(caches.open(SHELL).then(cache => Promise.allSettled([...new Set(local)].map(url => cache.add(url)))));
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(fetch(request).then(async response => {
      if (response.ok) await (await caches.open(SHELL)).put("/", response.clone()).catch(() => {});
      return response;
    }).catch(async () => (await caches.match("/")) ?? Response.error()));
  } else if (STATIC.test(url.pathname)) {
    event.respondWith(caches.match(request).then(async cached => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await (await caches.open(SHELL)).put(request, response.clone()).catch(() => {});
      return response;
    }));
  }
});
