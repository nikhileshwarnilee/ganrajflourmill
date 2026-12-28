let shopPrompt;
const standalone = matchMedia("(display-mode: standalone)");
let shopInstalled = standalone.matches || navigator.standalone === true;
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker
    .register("./sw.js")
    .catch((error) => console.warn("Shop offline page unavailable", error));
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  shopPrompt = event;
  if (location.hash === "#install" && data) render();
});
window.addEventListener("appinstalled", () => {
  shopPrompt = null;
  shopInstalled = true;
  document.querySelectorAll(".shopInstall").forEach((node) => node.remove());
  if (location.hash === "#install") render();
});
function installStrip() {
  if (shopInstalled || sessionStorage.getItem("hideShopInstall")) return "";
  return `<div class="shopInstall installStrip">
 <img src="./frontend/shop-192.png" alt="" width="32" height="32">
 <span>Order faster from your home screen</span>
 <a href="#install" onclick="requestShopInstall(event)">Install app</a>
 <button type="button" aria-label="Dismiss install suggestion" onclick="sessionStorage.setItem('hideShopInstall','1');this.parentElement.remove()">×</button></div>`;
}
async function requestShopInstall(event) {
  event.preventDefault();
  if (!shopPrompt) return go("install");
  const prompt = shopPrompt;
  shopPrompt = null;
  try {
    await prompt.prompt();
    const result = await prompt.userChoice;
    if (result.outcome === "accepted") shopInstalled = true;
  } catch {
    go("install");
  }
  if (shopInstalled)
    document.querySelectorAll(".shopInstall").forEach((node) => node.remove());
  if (location.hash === "#install") render();
}
function installPage() {
  const instructions = `<h3>Android</h3><p>Open this shop in Chrome. In the browser menu, choose <b>Add to Home screen</b> or <b>Install app</b> and confirm.</p>
 <h3>iPhone or iPad</h3><p>Open the shop in Safari. Tap <b>Share</b>, then <b>Add to Home Screen</b>. If offered, turn on <b>Open as Web App</b> and tap <b>Add</b>.</p>
 <h3>Computer</h3><p>Use the install icon in the address bar or the browser’s app menu if available.</p>`;
  return (
    back("", "Back to shop") +
    `<div class="narrow installGuide">${panel(
      esc(shopName()),
      '<img src="./frontend/shop-192.png" width="76" height="76" alt="">' +
        (shopInstalled
          ? "<p>Your app is installed. Open it from your home screen or apps list.</p>"
          : (!isSecureContext
              ? "<p>Open this shop over HTTPS to install the app.</p>"
              : (shopPrompt
                  ? '<button type="button" class="primary" onclick="requestShopInstall(event)">Install app</button>'
                  : "") + instructions) +
            "<small>You need an internet connection to shop and check orders.</small>"),
    )}</div>`
  );
}
