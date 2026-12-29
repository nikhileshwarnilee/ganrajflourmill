// A wake-up never includes private order data or account credentials.
self.addEventListener("push", (event) => {
  const owner = self.ownerPanel;
  event.waitUntil(
    self.registration.showNotification(
      self.deliveryPanel
        ? "Delivery update"
        : owner
          ? "Store activity"
          : "Order update",
      {
        body: self.deliveryPanel
          ? "Open the delivery app to see your assignments."
          : owner
            ? "Open owner notifications for the latest activity."
            : "Open the shop to see your latest order updates.",
        icon: self.deliveryPanel
          ? new URL("./driver-192.png", self.registration.scope).href
          : new URL(
              (owner ? "../" : "./") + "frontend/shop-192.png",
              self.registration.scope,
            ).href,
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
      const tab = tabs.find((t) =>
        [
          self.registration.scope,
          self.registration.scope + "index.php",
        ].includes(t.url.split(/[?#]/)[0]),
      );
      if (!tab) return self.clients.openWindow(url);
      await tab.focus();
      tab.postMessage("open-notices");
    })(),
  );
});
