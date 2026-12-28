let promptInstall = null,
  sharing = false,
  timerId = null,
  generation = 0,
  gpsNote = "";
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  promptInstall = e;
  if (typeof driver !== "undefined" && driver) driverTools();
});
window.addEventListener("appinstalled", () => {
  promptInstall = null;
  $("#installBox")?.remove();
});
async function installDriver() {
  if (!promptInstall) return;
  const prompt = promptInstall;
  promptInstall = null;
  await prompt.prompt();
  driverTools();
}
function driverTools() {
  const assigned = data.orders.some((o) => o.status === "Out for delivery");
  if (!assigned && sharing)
    return stopSharing("Your last delivery is complete.");
  $("#driverTools")?.remove();
  const showInstall =
    route === "account" &&
    !matchMedia("(display-mode: standalone)").matches &&
    !navigator.standalone;
  const install = showInstall
    ? `<details id="installBox"><summary>Install delivery app</summary><p>${!isSecureContext ? "Open the HTTPS site to install." : promptInstall ? btn("Install on this device", "installDriver()") : "On Android, open your browser menu and select Install app or Add to Home screen. On iPhone, open Safari and choose Share → Add to Home Screen."}</p></details>`
    : "";
  const showGPS =
    sharing || (assigned && ["dispatch", "order", "round"].includes(route));
  const gps = showGPS ? '<p>Practice route · Simulated location · Delivery OTP 654321</p>' : "";
  if (install || gps)
    ($(".head") || $("#message")).insertAdjacentHTML(
      "afterend",
      '<section id="driverTools">' + gps + install + "</section>",
    );
}
function stopSharing(reason = "Location sharing stopped.") {
  const active = sharing;
  sharing = false;
  generation++;
  clearTimeout(timerId);
  gpsNote = reason;
  if (active) {
    const body = new FormData();
    body.set("token", data.token);
    fetch("../api.php?portal=delivery&a=stopPosition", {
      method: "POST",
      body,
      keepalive: true,
    }).catch(() => {});
  }
  if (driver) driverTools();
}
function startSharing() {return message("Location is simulated in this practice copy.");
  if (!isSecureContext || !navigator.geolocation)
    return stopSharing(
      "Location requires HTTPS or localhost and a supported browser.",
    );
  if (sharing || document.hidden) return;
  sharing = true;
  gpsNote = "Waiting for location permission…";
  driverTools();
  const session = ++generation;
  const tick = () => {
    if (session !== generation || document.hidden) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (session !== generation || document.hidden) return;
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        try {
          await api("position", { lat, lon, accuracy: Math.round(accuracy) });
          if (session !== generation) return;
          gpsNote =
            "Updated " +
            new Date().toLocaleTimeString("en-IN") +
            " · ±" +
            Math.round(accuracy) +
            " m. Keep the app visible.";
          if ($("#gpsNote")) $("#gpsNote").textContent = gpsNote;
          timerId = setTimeout(tick, 20000);
        } catch {
          if (session === generation)
            stopSharing(
              "Sharing stopped. Check your network and assigned orders.",
            );
        }
      },
      (e) => {
        if (session === generation)
          stopSharing(
            e.code === 1
              ? "Location access denied. You can allow it in browser settings."
              : "Position unavailable. Try again outdoors.",
          );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  };
  tick();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && sharing)
    stopSharing(
      "Sharing stopped because the app was hidden. Tap Share location to resume.",
    );
});
window.addEventListener("pagehide", () => {
  if (sharing) stopSharing();
});
window.addEventListener("offline", () => {
  if (sharing) stopSharing("Offline. Reconnect to share your location.");
});
