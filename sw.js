importScripts("./shared/push.js");
// The shop never caches API responses, checkout, order details or account pages.
const prefix = "shop-offline:" + self.registration.scope + ":";
const cacheName = prefix + "3";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.add("./offline.html");
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter(
        (key) => key.startsWith(prefix) && key !== cacheName,
      );
      await Promise.all(old.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    request.mode !== "navigate" ||
    !["", "index.php", "info.php"].some(
      (path) => request.url.split("?")[0] === self.registration.scope + path,
    )
  )
    return;
  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return cache.match("./offline.html");
    }),
  );
});
