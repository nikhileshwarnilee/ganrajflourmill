// A wake-up never includes private order data or account credentials.
self.addEventListener("push", (event) => {
  const owner = self.registration.scope.endsWith("/admin/");
  event.waitUntil(
    self.registration.showNotification(
      owner ? "Store activity" : "Order update",
      {
        body: owner
          ? "Open owner notifications for the latest activity."
          : "Open the shop to see your latest order updates.",
        icon: new URL("../frontend/shop-192.png", self.registration.scope).href,
        tag: "shop-" + self.registration.scope,
      },
    ),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const url = self.registration.scope + "#notices";
      const tabs = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const tab = tabs.find((t) => t.url.startsWith(self.registration.scope));
      if (!tab) return self.clients.openWindow(url);
      await tab.focus();
      tab.postMessage("open-notices");
    })(),
  );
});
