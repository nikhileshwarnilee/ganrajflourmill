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
const gpsPreference = () =>
  "delivery-location:" + location.pathname + ":" + user.id;
let offeredTo = null;
async function offerSharing() {
  const key = gpsPreference();
  if (
    offeredTo === key ||
    document.hidden ||
    !isSecureContext ||
    !navigator.geolocation
  )
    return;
  offeredTo = key;
  const preference = localStorage.getItem(key);
  if (preference === "on") return startSharing();
  if (!preference && navigator.permissions) {
    try {
      const access = await navigator.permissions.query({ name: "geolocation" });
      // A shared browser may already have granted this origin access for another user.
      if (
        access.state === "prompt" &&
        driver &&
        key === gpsPreference() &&
        !localStorage.getItem(key)
      )
        startSharing();
    } catch {}
  }
}
function disableSharing() {
  localStorage.setItem(gpsPreference(), "off");
  stopSharing();
}
function driverTools() {
  const assigned = data.orders.some((o) => o.status === "Out for delivery");
  if (!assigned) offeredTo = null;
  if (!assigned && sharing) return stopSharing();
  if (assigned && !sharing) offerSharing();
  $("#driverTools")?.remove();
  const showInstall =
    route === "account" &&
    !matchMedia("(display-mode: standalone)").matches &&
    !navigator.standalone;
  const install = showInstall
    ? `<details id="installBox"><summary>Install delivery app</summary><p>${!isSecureContext ? "Open the HTTPS site to install." : promptInstall ? btn("Install on this device", "installDriver()") : "On Android, open your browser menu and select Install app or Add to Home screen. On iPhone, open Safari and choose Share → Add to Home Screen."}</p></details>`
    : "";
  const gps =
    assigned &&
    (sharing || route === "account" || !localStorage.getItem(gpsPreference()))
      ? '<div class="routeLocation">' +
        icon("pin") +
        (sharing
          ? '<span id="gpsNote" role="status">' +
            esc(gpsNote) +
            "</span>" +
            btn("Stop", "disableSharing()", "link")
          : btn("Share trip location with owner", "startSharing()", "link")) +
        "</div>"
      : "";
  if (install || gps)
    ($(".head") || $("#message")).insertAdjacentHTML(
      "afterend",
      '<section id="driverTools">' + gps + install + "</section>",
    );
}
function stopSharing(reason = "") {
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
  if (driver) {
    driverTools();
    if (reason && route === "account") message(reason, true);
  }
}
function startSharing() {
  if (!isSecureContext || !navigator.geolocation)
    return stopSharing(
      "Location requires HTTPS or localhost and a supported browser.",
    );
  if (
    sharing ||
    document.hidden ||
    !driver ||
    !data.orders.some((o) => o.status === "Out for delivery")
  )
    return;
  offeredTo = gpsPreference();
  sharing = true;
  gpsNote = "Share trip location with owner?";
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
          localStorage.setItem(gpsPreference(), "on");
          gpsNote = "Trip location shared with owner";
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
        if (session !== generation) return;
        if (e.code === 1) localStorage.setItem(gpsPreference(), "off");
        stopSharing(
          e.code === 1
            ? "Location blocked. Allow it in browser settings."
            : "Location unavailable.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  };
  tick();
}
function resumeTripSharing() {
  if (
    !document.hidden &&
    typeof driver !== "undefined" &&
    driver &&
    localStorage.getItem(gpsPreference()) === "on"
  )
    startSharing();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && sharing) stopSharing();
  else resumeTripSharing();
});
window.addEventListener("pagehide", () => {
  if (sharing) stopSharing();
});
window.addEventListener("pageshow", resumeTripSharing);
window.addEventListener("online", resumeTripSharing);
window.addEventListener("offline", () => {
  if (sharing) stopSharing();
});
