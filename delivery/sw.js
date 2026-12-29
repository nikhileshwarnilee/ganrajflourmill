self.deliveryPanel = true;
importScripts("../shared/push.js");
// Only cache the static disconnected page. Orders, addresses and session data stay network-only.
const cacheName = "delivery-offline-" + self.registration.scope + "-1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.add("./offline.html"))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.mode !== "navigate" ||
    !event.request.url.startsWith(self.registration.scope)
  )
    return;
  event.respondWith(
    fetch(event.request).catch(() =>
      caches.open(cacheName).then((cache) => cache.match("./offline.html")),
    ),
  );
});
