const portal = document.documentElement.dataset.portal;
const siteRoot = portal === "shop" ? "./" : "../";
const apiURL = new URL("../api.php", document.currentScript.src);
const $ = (q) => document.querySelector(q);
let data,
  s,
  user,
  staff,
  owner,
  driver,
  groups,
  route,
  id,
  term = "",
  cat = "",
  sort = "",
  selected = {},
  cart = JSON.parse(localStorage.getItem("ganrajBasket") || "{}"),
  saved = JSON.parse(localStorage.getItem("ganrajSaved") || "[]");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const icons = {
  leaf: "M12 22V11M12 16C4 16 2 11 2 6c7 0 10 4 10 10ZM12 12C12 5 16 2 22 2c0 6-3 10-10 10Z",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1116 0ZM15 10a3 3 0 11-6 0 3 3 0 016 0",
  search: "M18 10a8 8 0 11-16 0 8 8 0 0116 0Zm-2 6 6 6",
  user: "M16 7a4 4 0 11-8 0 4 4 0 018 0ZM4 21a8 7 0 0116 0",
  bag: "M4 7h16l1 14H3L4 7ZM8 10V6a4 4 0 018 0v4",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  All: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  Flours:
    "M2 22 18 6M8 16Q1 15 5 8q5 3 3 8 1-3 8 3-6 3-8-3ZM13 11Q7 9 11 3q4 3 2 8 5-1 7 3-4 3-7-3ZM16 8q-1-6 6-6 0 7-6 6Z",
  Snacks:
    "M2 11h20q-1 10-10 10T2 11ZM5 11Q3 6 8 6q3-7 7-1 5-1 5 6M9 9l1-1m4 0 1 1",
  Sweets:
    "M2 15a5 5 0 1010 0 5 5 0 10-10 0ZM12 15a5 5 0 1010 0 5 5 0 10-10 0ZM7 10a5 5 0 1110 0M5 14h1m9 1h1M11 7h1",
  Chutneys:
    "M6 3h12v4H6zM7 7l-2 4v8q0 2 2 2h10q2 0 2-2v-8l-2-4M5 12h14M5 17h14",
  heart: "M12 21 3 12C-3 4 7-1 12 6c5-7 15-2 9 6Z",
  truck:
    "M2 17V5h13v12H8M15 9h4l3 5v3h-2M8 17a3 3 0 11-6 0 3 3 0 016 0ZM20 17a3 3 0 11-6 0 3 3 0 016 0Z",
  close: "M5 5l14 14M19 5 5 19",
};
const icon = (k) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${Object.hasOwn(icons, k) ? icons[k] : icons.leaf}"/></svg>`;

async function api(a, params = {}) {
  const body = params instanceof FormData ? params : new FormData();
  if (body !== params)
    Object.entries(params).forEach(([k, v]) => body.append(k, v));
  body.set("token", data?.token || "");
  const url = new URL(apiURL);
  url.search = new URLSearchParams({ portal, a });
  let r;
  try {
    r = await fetch(url, { method: "POST", body, cache: "no-store" });
  } catch {
    throw Error("Could not reach the shop. Check your connection and retry.");
  }
  const result = await r.json().catch(() => null);
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    const reason = {
      403: "The server blocked the request.",
      404: "The shop API was not found. Check the deployment path.",
      413: "The upload is too large.",
      429: "Too many requests. Wait a moment and try again.",
      500: "The shop encountered a server error.",
      503: "The shop is temporarily unavailable.",
    }[r.status];
    throw Error(
      (reason ||
        (r.redirected
          ? "The API request was redirected."
          : "Unexpected server response.")) +
        " (HTTP " +
        r.status +
        " · " +
        url.pathname +
        " · " +
        a +
        ")",
    );
  }
  if (result.error) throw Error(result.error);
  if (!r.ok) throw Error("Request failed (HTTP " + r.status + " · " + a + ")");
  return result;
}

Object.assign(icons, {
  box: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5",
  sort: "M7 4v16m-4-4 4 4 4-4M17 20V4m-4 4 4-4 4 4",
  down: "M6 9l6 6 6-6",
  back: "M21 12H3m7-7-7 7 7 7",
  settings:
    "M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M7 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0M14 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0M8 18a2 2 0 1 1 4 0 2 2 0 1 1-4 0",
  plus: "M5 12h14M12 5v14",
  check: "M4 12l5 5L20 6",
  clock: "M21 12a9 9 0 11-18 0 9 9 0 0118 0M12 7v6l4 2",
  tick: "M20 6 9 17l-5-5",
  chart: "M4 21V11M11 21V4M18 21v-7",
});
const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
const href = (path, label, cls = "") =>
  `<a class="${cls}" href="#${path}">${label}</a>`;
const btn = (label, action, cls = "primary") =>
  `<button type="button" class="${cls}" onclick="${action}">${staff && label === "Refresh" ? icon("refresh") : ""}${label}</button>`;
const hidden = (k, v) => `<input type="hidden" name="${k}" value="${esc(v)}">`;
function input(k, l, type = "text", v = "", req = true, attr = "") {
  return `<label>${l}<input type="${type}" name="${k}" value="${esc(v)}" ${req ? "required" : ""} ${type === "file" ? 'accept="image/jpeg,image/png,image/webp"' : ""} ${type === "number" ? 'min="0"' : ""} ${attr}></label>`;
}
const area = (k, l, v = "", req = true) =>
  `<label>${l}<textarea name="${k}" ${req ? "required" : ""}>${esc(v)}</textarea></label>`;
const form = (a, body, label) =>
  `<form novalidate data-action="${a}">${body}<div role="alert"></div><button type="submit" class="primary">${label}</button></form>`;
const head = (text, action = "") =>
  `<div class="row head"><h1>${staff ? icon(staffSymbol()) : ""}${esc(text)}</h1>${action}</div>`;
const back = (path, label) => href(path, icon("back") + label, "back");
const panel = (title, body) =>
  `<section class="panel"><h2>${staff ? icon(panelSymbol(title)) : ""}${title}</h2>${body}</section>`;
const empty = (text, cta = "") =>
  `<div class="empty">${icon("box")}<h3>${esc(text)}</h3>${cta}</div>`;
const product = (key) => data.products.find((p) => p.id == key);
const group = (key) => groups.get(Number(key)) || [];
const sku = (key) =>
  group(key).find((p) => p.id == selected[key]) ||
  group(key).find((p) => p.available) ||
  group(key)[0];
const shopName = () => s.brand || "Store";
const brand = () =>
  href(
    "",
    (s.logo
      ? `<img data-size="${esc(s.logoSize || "auto")}" src="${esc(s.logo)}" alt="${s.hideBrand || !s.brand ? esc(shopName()) : ""}">`
      : `<svg class="mark" viewBox="0 0 44 46" aria-hidden="true"><path d="M12 17V12a10 10 0 0 1 20 0v5" stroke-width="3.6"/><path fill="currentColor" d="M7 13Q3 13 3 19L1 36Q1 44 10 44H34Q43 44 43 36L41 19Q41 13 36 13Z"/><path stroke="white" stroke-width="3" d="M13 28q9 12 18 0"/></svg>`) +
      (s.logo && (s.hideBrand || !s.brand) ? "" : esc(shopName())),
    s.logo && !s.hideBrand && s.brand ? "brand withName" : "brand",
  );
function message(text, bad = false) {
  let node = $("#message");
  node.className = bad ? "error" : "success";
  node.textContent = text;
  node.scrollIntoView({ block: "nearest" });
}
window.onunhandledrejection = (e) => message(e.reason.message, true);
async function loadState(payload) {
  data = payload || (await api("state"));
  timingLoaded = performance.now();
  s = data.settings;
  // Resolve starter images and uploads without changing existing database records.
  const imagePath = (path) =>
    path &&
    siteRoot + (path.startsWith("uploads/") ? "" : "frontend/images/") + path;
  s.hero = imagePath(s.hero);
  for (const slide of s.banners) slide.image = imagePath(slide.image);
  s.logo = imagePath(s.logo);
  for (const p of data.products) p.image = imagePath(p.image);
  user = data.me;
  owner = user.role === "owner";
  driver = user.role === "delivery";
  staff = owner || driver;
  groups = new Map();
  for (const p of data.products) {
    let key = p.parent || p.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  for (const k of ["color", "accent", "background"])
    document.documentElement.style.setProperty("--" + k, s[k]);
  if (!staff && portal === "shop") {
    for (let k in cart)
      if (!product(k)?.available || !(cart[k] > 0)) delete cart[k];
      else cart[k] = Math.min(cart[k], 50);
    persist();
  }
}
function go(path) {
  if (location.hash.slice(1) === path) render();
  else location.hash = path;
}
async function refresh(path = location.hash.slice(1), note = "") {
  await loadState();
  history.replaceState(null, "", "#" + path);
  render();
  if (note) message(note);
}
const signed = () => user && user.role !== "guest";
function render() {
  if (!data) return;
  if (portal !== "shop" && !staff) {
    if (portal === "owner") clearInterval(locationTimer);
    if (portal === "delivery" && sharing) stopSharing();
    return staffLogin();
  }
  let [key, val] = location.hash.slice(1).split("/");
  route = key || (owner ? "overview" : driver ? "dispatch" : "shop");
  id = Number(val) || 0;
  document.body.className = staff ? (driver ? "staff courier" : "staff") : "";
  $("header").innerHTML = staff
    ? sidebar()
    : `<div class="wrap nav">${brand()}
 ${href("area", icon("pin") + "<span>Delivery areas</span>" + icon("down"), "place")}
 <div class="search">${icon("search")}<input type="search" aria-label="Search products" placeholder="Search for flours, snacks, sweets..." value="${esc(term)}" oninput="search(this.value)"><kbd>/</kbd></div>
 ${href("orders", icon("box") + "<span>My orders</span>" + (user ? alertBadge() : ""), "navlink")}
 ${href(signed() ? "account" : "login", icon("user") + "<span>" + (signed() ? "Account" : "Sign in") + "</span>", "navlink")}
 ${href("checkout", icon("bag") + 'Cart <b id="count">' + count() + "</b>", "primary cart")}</div>`;
  $("footer").innerHTML = staff ? "" : shopFooter();
  const pages = portalPages();
  document.title =
    shopName() + " · " + route.charAt(0).toUpperCase() + route.slice(1);
  if (staff) document.body.dataset.page = route;
  $("main").className = staff ? "workspace" : "wrap";
  $("main").innerHTML =
    (staff ? staffBar() : "") +
    '<div id="message" role="status"></div>' +
    (Object.hasOwn(pages, route)
      ? pages[route]()
      : empty("Page unavailable", href("", "Go home", "primary")));
  if (!driver && route === "invoice") showInvoice();
  if (portal === "shop") offerOrderAlerts();
  if (route === "order" && user) readOrderUpdates(id);
  if (["notices", "noticeSettings"].includes(route)) deviceControls();
  if (owner) relatedNavigation();
  if (owner && route === "performance") renderReport();
  if (owner && route === "timingSettings") previewTiming();
  if (owner) watchDrivers();
  if (driver) driverTools();
  if (route === "account" && signed() && !staff)
    document
      .querySelector("main .head")
      .insertAdjacentHTML(
        "afterend",
        href("addresses", icon("pin") + "My addresses", "primary"),
      );
  if (portal === "shop") startBanners();
  if ($("#cards")) grid();
  else if ($("#fast")) fast();
  if ($("nav .active"))
    $("nav .active").scrollIntoView({ block: "nearest", inline: "nearest" });
  window.scrollTo(0, 0);
}
window.onhashchange = () => {
  render();
  if (
    [
      "orders",
      "kitchen",
      "production",
      "routes",
      "load",
      "round",
      "issues",
      "cancelPolicy",
      "notices",
      "noticeSettings",
      "reports",
      "performance",
      "timingSettings",
      "order",
      "dispatch",
      "cash",
      "overview",
      "team",
      "customers",
    ].includes(route)
  ) {
    const current = location.hash;
    loadState().then(() => {
      if (location.hash === current && !$("main :focus")) render();
    });
  }
};
async function logout() {
  if (driver) stopSharing();
  await detachDevice();
  await api("logout");
  term = cat = "";
  await refresh("");
}
document.onsubmit = async (e) => {
  e.preventDefault();
  e.target.querySelectorAll(".combo input").forEach(checkCombo);
  if (e.target.dataset.action === "product" && !validateProduct()) return;
  if (e.target.dataset.action === "policies" && !collectPages(e.target)) return;
  let invalid = e.target.querySelector(":invalid");
  if (invalid) {
    const group = invalid.closest("details");
    if (group) group.open = true;
    let label =
      invalid.getAttribute("aria-label") ||
      invalid.labels?.[0]?.firstChild?.textContent ||
      "Field";
    e.target.querySelector("[role=alert]").textContent =
      label + " — " + invalid.validationMessage;
    invalid.focus();
    return;
  }
  let el = e.target,
    a = el.dataset.action,
    params = new FormData(el),
    error = el.querySelector("[role=alert]");
  error.textContent = "";
  e.submitter.disabled = true;
  try {
    if (a === "pin") {
      let pin = params.get("pin").trim();
      if (!s.pins.split(",").includes(pin))
        throw Error("We do not deliver to that PIN code yet.");
      localStorage.setItem("punePin", pin);
      return message("Delivery is available in " + pin);
    }
    if (a === "checkout") {
      params.set("cart", JSON.stringify(cart));
      params.set("total", totals().total);
    }
    if (a === "status" && driver) await preparePhotos(params);
    const r = await api(a, params);
    if (a === "caseAction")
      return await refresh(
        driver ? "dispatch" : "order/" + params.get("id"),
        "Order updated",
      );
    if (a === "timingSettings")
      return await refresh("timingSettings", "Delivery timing saved");
    if (a === "reviseTiming")
      return await refresh(
        "order/" + params.get("id"),
        "Expected time updated",
      );
    if (a === "cancelSettings")
      return await refresh("cancelPolicy", "Cancellation settings saved");
    if (a.startsWith("upi"))
      return await refresh(
        "order/" + params.get("id"),
        a === "upiReference"
          ? "Reference submitted for verification"
          : "Order updated",
      );
    if (a === "status" && driver && params.get("origin") === "round")
      return await afterDoor(params.get("id"));
    if (a === "status")
      return await refresh(
        "dispatch",
        "Delivery confirmed for #" + params.get("id"),
      );
    if (r.moved) return await refresh("team", r.moved + " orders reassigned.");
    if (r.setup) return accessStep("setup");
    if (r.verify) return accessStep("verify", r.verify, r.purpose);
    if (r.done === "smtp")
      return await refresh(
        "smtp",
        "Email verified. SMTP is active for all accounts.",
      );
    if (r.done === "confirmEmail")
      return await refresh("account", "Email verified successfully.");
    if (r.done === "reset")
      return await refresh(
        portal === "shop" ? "login" : "",
        "Password updated. Sign in again.",
      );
    if (a === "checkout") {
      cart = {};
      persist();
      await refresh("order/" + r.id, "Order #" + r.id + " created");
      if (params.get("method").startsWith("Razorpay")) await pay(r.id);
      return;
    }
    let to = {
      invoiceSettings: "invoiceSettings",
      noticeSettings: "noticeSettings",
      master: params.get("kind") === "unit" ? "units" : "categories",
      product: "products",
      address: "addresses",
      removeAddress: "addresses",
      rider: "team",
      defaultDriver: "team",
      deleteDriver: "team",
      editDriver: "team",
      account: "account",
      policies: "policies",
      appearance: "appearance",
      banners: "banners",
      areas: "areas",
      pickupRules: "pickupRules",
      collectionRules: "collectionRules",
      payments: "payments",
    }[a];
    if (a === "verify" && signed() && route === "account") to = "account";
    if (!to) {
      await loadState();
      if (
        user?.role === "customer" &&
        ["login", "register", "setup"].includes(a)
      )
        sessionStorage.removeItem(alertPromptKey());
      to = staff ? "" : id === 1 ? "checkout" : id === 2 ? "orders" : "";
      history.replaceState(null, "", "#" + to);
      render();
      if (a === "register" && data.mailReady && !user.verified) {
        $("#message").innerHTML =
          "Account created. " +
          href("account", "Verify your email", "link") +
          " now or later for account recovery.";
        $("#message").className = "success";
      }
      return;
    }
    await refresh(
      to,
      a === "deleteDriver"
        ? "Driver deleted. Past records have been kept."
        : "Changes saved",
    );
  } catch (err) {
    if (error.isConnected) {
      error.textContent = err.message;
      error.scrollIntoView({ block: "nearest" });
    } else message(err.message, true);
  } finally {
    e.submitter.disabled = false;
  }
};
