Object.assign(icons, {
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
});
const alertBadge = () =>
  `<span class="alertCount" ${data.inbox?.newCount ? "" : "hidden"}>${data.inbox?.newCount || 0}</span>`;
function invoiceSettings() {
  const c = data.invoiceSettings;
  const pct = (key, label) =>
    input(key, label, "number", c[key], true, 'step="0.01" max="99.99"');
  return (
    back("settings", "Store settings") +
    head("Invoices") +
    form(
      "invoiceSettings",
      panel(
        "Issue invoices",
        `<label><input type="checkbox" name="auto" ${c.auto ? "checked" : ""}> Create an invoice after each successful delivery</label>
 <p>Split orders receive one invoice per handover. The delivery charge appears only on the first. If automatic creation is off, open a delivered order to issue it manually.</p>` +
          input(
            "prefix",
            "Number prefix",
            "text",
            c.prefix,
            true,
            'maxlength="8" pattern="[A-Za-z0-9\\-]+"',
          ) +
          `<small>Number format · Prefix – order number – delivery ID. Issued invoices keep the original details.</small>`,
      ) +
        panel(
          "Customer access",
          '<label>Invoices in My orders<select name="customerAccess">' +
            [
              ["off", "Off · owner only"],
              ["view", "View only"],
              ["download", "View, download PDF and print"],
            ]
              .map(
                ([value, label]) =>
                  '<option value="' +
                  value +
                  '"' +
                  (value === c.customerAccess ? " selected" : "") +
                  ">" +
                  label +
                  "</option>",
              )
              .join("") +
            "</select></label><small>Applies to existing and future invoices. View only hides the download and print buttons.</small>",
        ) +
        panel(
          "Seller details",
          `<b>${esc(data.sitePages.legal)}</b><p>${esc(data.sitePages.address)}<br>${esc(data.sitePages.email)} · ${esc(data.sitePages.phone)}</p>
 <p>Review these details under Business details & policies before issuing invoices.</p>
 <label><input type="checkbox" name="showLogo" ${c.showLogo ? "checked" : ""}> Include shop logo</label>` +
            area("footer", "Footer (optional)", c.footer, false),
        ) +
        panel(
          "GST included in prices",
          `<label><input type="checkbox" name="gst" ${c.gst ? "checked" : ""}> Show local CGST and SGST breakdown</label>
 <p>Use only when the same GST rate applies to all products. The delivery fee has its own rate. This does not change checkout prices. Confirm rates and invoice requirements with your accountant.</p><div class="duo">` +
            pct("tax", "Product rate (%)") +
            pct("feeTax", "Delivery fee rate (%)") +
            "</div>",
        ),
      "Save invoice settings",
    )
  );
}
function noticeSettings() {
  const c = data.noticeSettings;
  const tick = (key, label) =>
    `<label><input type="checkbox" name="${key}" ${c[key] ? "checked" : ""}> ${label}</label>`;
  return (
    back("settings", "Store settings") +
    head("Order notifications", btn("Refresh", "refresh()", "outline")) +
    form(
      "noticeSettings",
      panel(
        "Who gets each update?",
        `<p>Selected events appear in the recipient’s inbox. Turn on email or device alerts below to send them outside the shop.</p>
 <div class="noticeChoices"><b>Order event</b><b>Customer</b><b>Owner</b>
 ${Object.entries(data.topics)
   .map(
     ([key, label]) =>
       `<span>${label}</span>${["customer", "owner"].map((role) => `<label><input type="checkbox" name="${role}[]" aria-label="${role} · ${label}" value="${key}" ${c[role].includes(key) ? "checked" : ""}></label>`).join("")}`,
   )
   .join("")}</div>`,
      ) +
        panel(
          "Email alerts",
          `<p>${data.smtp?.hostingMail ? "Reconnect SMTP to resume email alerts." : data.mailReady ? "SMTP active" : "Activate Email & SMTP to start sending."} Emails go to verified account addresses. Guest orders use the in-app inbox.</p>
 ${tick("customerMail", "Email customers")}${tick("ownerMail", "Email the owner · " + esc(user.email))}`,
        ) +
        panel(
          "Device notifications",
          `<p>Enable the channels here, then open Notifications and allow alerts on each device. Requires HTTPS or localhost. Device alerts use a private reminder to open the inbox.</p>
 ${tick("customerPush", "Allow customer device alerts")}${tick("ownerPush", "Allow owner device alerts")}${tick("deliveryPush", "Allow driver assignment alerts")}`,
        ),
      "Save notification settings",
    ) +
    '<section class="panel" id="deviceControl"></section>' +
    '<div id="pushTests">' +
    pushTestPanel() +
    "</div>" +
    panel(
      "Outgoing notifications",
      `<p>${data.queue.pending - data.queue.failed} queued · ${data.queue.failed} failed after five attempts</p><p>Pending jobs retry when another alert is sent or the scheduled worker runs.</p>${data.queue.failed ? btn("Retry failed alerts", "retryNotices()", "outline") : ""}`,
    )
  );
}
function pushTestPanel() {
  const c = data.noticeSettings;
  return panel(
    "Test push delivery",
    "<p>Save the switches above, then open Notifications or Alerts on each device and allow alerts. Only that device can check its browser permission. Select one subscribed account to send a test.</p>" +
      [
        ["owner", "Owner"],
        ["delivery", "Driver"],
        ["customer", "Customer"],
      ]
        .map(([role, label]) => {
          const targets = data.pushTargets.filter((t) => t.role === role);
          return (
            '<div class="pushTest"><b>' +
            label +
            "</b>" +
            (!c[role + "Push"]
              ? "<small>Disabled</small>"
              : !targets.length
                ? "<small>No subscribed devices</small>"
                : '<select aria-label="' +
                  label +
                  ' test recipient"><option value="">Choose account</option>' +
                  targets
                    .map(
                      (t) =>
                        '<option value="' +
                        t.id +
                        '">' +
                        esc(t.name) +
                        " #" +
                        t.id +
                        " · " +
                        t.devices +
                        " device(s)</option>",
                    )
                    .join("") +
                  "</select>" +
                  btn("Send test", "testPush(this)", "outline")) +
            '<small role="status"></small></div>'
          );
        })
        .join(""),
  );
}
async function testPush(button) {
  const row = button.closest(".pushTest"),
    result = row.querySelector('[role="status"]'),
    id = row.querySelector("select").value;
  if (!id) {
    result.textContent = "Choose the account to test.";
    return;
  }
  button.disabled = true;
  result.textContent = "Sending…";
  try {
    const r = await api("testPush", { id });
    result.textContent =
      "Push service accepted " +
      r.accepted +
      " device(s). Check the selected device for an alert.";
  } catch (e) {
    result.textContent = e.message;
  } finally {
    button.disabled = false;
  }
}
async function retryNotices() {
  await api("retryNotices");
  await refresh("noticeSettings", "Retry scheduled");
}
function invoiceLinks(o) {
  if (driver || o.demo || o.method === "Razorpay Test") return "";
  const docs = data.invoices.filter((i) => i.order_id === o.id);
  const runs = o.run_no
    ? data.runs.filter((r) => r.order_id === o.id)
    : o.status === "Delivered" && o.paid
      ? [{ id: 0, total: o.total }]
      : [];
  const links = runs
    .map((r) => {
      const doc = docs.find((i) => i.run_id === r.id);
      return doc
        ? href(
            "invoice/" + doc.id,
            icon("sheet") + " View " + esc(doc.number) + " · " + money(r.total),
            "outline",
          )
        : owner
          ? btn(
              "Issue invoice · " + money(r.total),
              "createInvoice(" + o.id + "," + r.id + ",this)",
              "outline",
            )
          : "";
    })
    .join("");
  return links
    ? panel("Invoices", '<div class="flex">' + links + "</div>")
    : "";
}
async function createInvoice(id, run, button) {
  button.disabled = true;
  try {
    const result = await api("issueInvoice", { id, run });
    await refresh("invoice/" + result.invoice);
  } finally {
    button.disabled = false;
  }
}
function invoicePage() {
  return '<div id="invoicePage" role="status">Loading invoice…</div>';
}
async function showInvoice() {
  const target = $("#invoicePage");
  try {
    const result = await api("invoice", { id });
    if (!target.isConnected) return;
    const d = result.document,
      b = d.seller;
    const taxMoney = (n) => "₹" + (n / 100).toFixed(2);
    const line = (label, value) =>
      `<div class="row"><span>${esc(label)}</span><b>${value}</b></div>`;
    const tax = d.tax;
    target.innerHTML =
      back("order/" + result.order_id, "Order #" + result.order_id) +
      (result.canDownload
        ? `<div class="tools"><button class="primary" onclick="downloadInvoice(this)" data-number="${esc(result.number)}">Download PDF</button>${btn("Print", "window.print()", "outline")}</div>`
        : "") +
      `<section id="invoicePaper">
 <div class="billTop">${d.logo ? `<img src="${siteRoot}${esc(d.logo)}" alt="">` : ""}<div><h1>Invoice</h1><strong>${esc(result.number)}</strong></div></div>
 <div class="billColumns"><div><small>Sold by</small><h3>${esc(b.legal)}</h3>${esc(b.address)}<br>${esc(b.phone)}<br>${esc(b.email)}
 ${b.gst ? "<br>GSTIN · " + esc(b.gst) : ""}${b.fssai ? "<br>FSSAI · " + esc(b.fssai) : ""}</div>
 <div><small>Bill to</small><h3>${esc(d.recipient)}</h3>${esc(d.address)}<br>${esc(d.phone)}</div></div>
 <p>Order #${result.order_id} · Issued ${esc(result.issued)} IST<br>Delivered ${esc(d.delivered || "—")} · ${esc(d.method)}</p>
 <table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>
 ${d.items.map((p) => `<tr><td>${esc(p.name)}<small>${esc(p.pack)}</small></td><td>${p.qty}</td><td>${money(p.price)}</td><td>${money(p.price * p.qty)}</td></tr>`).join("")}</tbody></table>
 <div class="billSum">${line("Products", money(d.total - d.fee))}${line("Delivery", money(d.fee))}
 ${tax ? `<p>GST included · Products ${esc(tax.rate)}% · Delivery ${esc(tax.feeRate)}%</p>` + line("Taxable amount", taxMoney(tax.base)) + line("CGST", taxMoney(tax.cgst)) + line("SGST", taxMoney(tax.sgst)) : ""}
 ${line("Total paid", money(d.total))}</div>
 <p class="billNote">${esc(d.footer)}</p></section>`;
  } catch (e) {
    target.textContent = e.message;
  }
}
async function downloadInvoice(button) {
  button.disabled = true;
  const paper = $("#invoicePaper");
  try {
    if (!owner) {
      const current = await api("invoice", { id });
      if (!current.canDownload || !paper.isConnected) {
        button.closest(".tools")?.remove();
        return;
      }
    }
    if (!window.html2pdf)
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = siteRoot + "shared/html2pdf.bundle.min.js";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    await document.fonts.ready;
    const clone = paper.cloneNode(true);
    clone.classList.add("pdfCopy");
    await html2pdf()
      .set({
        margin: 10,
        filename: button.dataset.number + ".pdf",
        html2canvas: { scale: 2, windowWidth: 1024 },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: "css", avoid: ["tr", ".billSum"] },
      })
      .from(clone)
      .save();
  } catch {
    message(
      "Could not download this invoice. Refresh the page and try again.",
      true,
    );
  } finally {
    button.disabled = false;
  }
}

function notices() {
  if (!user)
    return empty(
      "Sign in or place an order to see updates",
      href("login", "Sign in", "primary"),
    );
  return (
    back(
      owner ? "overview" : driver ? "dispatch" : "orders",
      owner ? "Overview" : driver ? "My deliveries" : "My orders",
    ) +
    head("Notifications", btn("Refresh", "refresh()", "outline")) +
    '<section class="panel" id="deviceControl"></section>' +
    '<div id="noticeRows">' +
    noticeRows() +
    "</div>"
  );
}
function noticeRows() {
  const box = data.inbox;
  return (
    `<div class="tools"><b>${box.newCount} unread</b>${box.newCount ? btn("Mark all as read", "markAlerts()", "outline") : ""}</div>` +
    (box.rows.length
      ? '<div class="panel">' +
        box.rows
          .map((n) =>
            href(
              n.order_id
                ? "order/" + n.order_id
                : driver
                  ? "dispatch"
                  : "notices",
              `<span><b>${n.seen ? "" : "● "}${esc(n.title)}</b><span>${esc(n.body)}</span><small>${esc(n.created)} IST</small></span>${icon("arrow")}`,
              "noticeRow" + (n.seen ? "" : " unread"),
            ),
          )
          .join("") +
        "</div><small>Showing the latest 100 updates.</small>"
      : empty("No order updates yet"))
  );
}
function applyInbox(box) {
  data.inbox = box;
  for (const badge of document.querySelectorAll(".alertCount")) {
    badge.hidden = !box.newCount;
    badge.textContent = box.newCount;
  }
  if ($("#noticeRows")) $("#noticeRows").innerHTML = noticeRows();
}
async function markAlerts() {
  applyInbox(await api("readAlerts", { id: data.inbox.rows[0].id }));
}
async function pollAlerts() {
  if (!user || !data?.inbox || document.hidden) return;
  const original = data;
  try {
    const box = await api("inbox");
    if (original !== data) return;
    if (
      box.rows[0]?.id !== data.inbox.rows[0]?.id ||
      box.newCount !== data.inbox.newCount
    )
      applyInbox(box);
  } catch {}
}
setInterval(pollAlerts, 30000);
document.addEventListener("visibilitychange", pollAlerts);
const deviceKey = () => "store-notify-" + portal;
function subscriptionFields(sub) {
  const url = new URL(sub.endpoint);
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    url.hash
  )
    throw Error("The browser supplied an unsupported notification address.");
  return { provider: url.hostname, resource: url.pathname + url.search };
}
async function subscriptionId(sub) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(sub.endpoint),
  );
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
function matchesPushKey(sub) {
  const key = sub.options?.applicationServerKey;
  if (!key || !data.pushKey) return true;
  return (
    btoa(String.fromCharCode(...new Uint8Array(key)))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "") === data.pushKey
  );
}
async function deviceSubscribed() {
  const reg = await navigator.serviceWorker.getRegistration("./");
  if (reg?.scope !== new URL("./", location.href).href || !reg.pushManager)
    return false;
  const sub = await reg.pushManager.getSubscription();
  return !!(
    sub &&
    matchesPushKey(sub) &&
    data.deviceIds?.includes(await subscriptionId(sub))
  );
}

function alertPromptKey() {
  return (
    "order-alerts:" +
    new URL("./", location.href).pathname +
    (shopInstalled ? "app:" : "web:") +
    user.id
  );
}

async function offerOrderAlerts() {
  if (
    user?.role !== "customer" ||
    !data.pushKey ||
    !isSecureContext ||
    ["notices", "invoice", "install", "login", "register"].includes(route)
  )
    return;
  const anchor = $("#message");
  const key = alertPromptKey();
  if (sessionStorage.getItem(key)) return;
  const supported =
    "Notification" in window &&
    "PushManager" in window &&
    "serviceWorker" in navigator;
  let description =
    "Get updates on this device when your order is on the way or delivered.";
  let action = btn("Allow alerts", "toggleDevice(true,this)", "primary");
  if (!supported) {
    const ios =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!ios || shopInstalled) return;
    description =
      "Add the shop to your Home Screen and open the app to enable order alerts.";
    action = href("install", "How to install", "outline");
  } else if (Notification.permission === "denied") {
    description =
      "Alerts are blocked. Allow notifications in your browser or app settings, then open My orders → Notifications.";
    action = "";
  } else if (Notification.permission === "granted") {
    try {
      if (await deviceSubscribed()) return;
    } catch {
      // Offer setup again if this browser could not read the previous subscription.
    }
  }
  if (!anchor?.isConnected || sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, "shown");
  anchor.insertAdjacentHTML(
    "afterend",
    '<aside class="orderAlerts" aria-label="Order alerts">' +
      icon("bell") +
      "<div><b>Order alerts</b><small>" +
      description +
      '</small><small role="status"></small></div>' +
      action +
      btn(
        action ? "Not now" : "Dismiss",
        "this.closest('aside').remove()",
        "link",
      ) +
      "</aside>",
  );
}

async function deviceControls() {
  const target = $("#deviceControl");
  if (!target) return;
  if (
    !window.isSecureContext ||
    !("serviceWorker" in navigator) ||
    !("Notification" in window)
  ) {
    target.textContent =
      "Device alerts need a supported browser and HTTPS. On iPhone, open the installed shop app.";
    return;
  }
  const permission = Notification.permission;
  let subscribed = false;
  try {
    subscribed = await deviceSubscribed();
  } catch {}
  if (!target.isConnected) return;
  const enabled = subscribed && permission === "granted";
  target.innerHTML =
    (portal === "shop"
      ? "<h2>Order alerts on this device</h2>"
      : "<h2>Test notifications on this device</h2>") +
    "<p>Browser permission · <b>" +
    { granted: "Allowed", denied: "Blocked", default: "Not requested" }[
      permission
    ] +
    "</b> · Push alerts " +
    (enabled && data.pushKey ? "subscribed" : "off") +
    "</p>" +
    (permission === "denied"
      ? "<p>Allow notifications in this site’s browser settings, then refresh.</p>"
      : portal === "shop"
        ? ""
        : btn("Test this device", "testLocalAlert(this)", "outline")) +
    (permission === "denied"
      ? ""
      : (data.pushKey && "PushManager" in window) || enabled
        ? btn(
            enabled ? "Turn off device alerts" : "Allow device alerts",
            "toggleDevice(" + !enabled + ",this)",
            "outline",
          )
        : "<small>Push alerts are unavailable or disabled for this panel.</small>") +
    '<p role="status"></p>';
}
async function notificationWorker() {
  const reg = await navigator.serviceWorker.register("./sw.js");
  if (!reg.active) {
    await new Promise((resolve, reject) => {
      const worker = reg.installing || reg.waiting;
      const timer = setTimeout(
        () => reject(Error("Notification worker is starting. Try again.")),
        8000,
      );
      const ready = () => {
        if (reg.active) {
          clearTimeout(timer);
          resolve();
        }
      };
      worker?.addEventListener("statechange", ready);
      ready();
    });
  }
  return reg;
}
async function testLocalAlert(button) {
  if (portal === "shop") return;
  const target = button.closest("#deviceControl");
  button.disabled = true;
  let note;
  try {
    if (
      Notification.permission !== "granted" &&
      (await Notification.requestPermission()) !== "granted"
    )
      throw Error("Notifications were not allowed.");
    const reg = await notificationWorker();
    await reg.showNotification(
      "Test · " + { owner: "Owner", delivery: "Driver" }[portal],
      { body: "Notifications work on this device.", tag: "test-" + portal },
    );
    note =
      "Local test sent. Check your device notifications. This does not enable push alerts.";
  } catch (e) {
    note = e.message || "Notification test failed.";
  }
  await deviceControls();
  if (target.isConnected && target.querySelector('[role="status"]'))
    target.querySelector('[role="status"]').textContent = note;
}
async function toggleDevice(enable, button) {
  const target = button.closest("#deviceControl, .orderAlerts");
  const status = target.querySelector('[role="status"]');
  button.disabled = true;
  let stage = "Browser permission";
  status.textContent = "Checking notification permission…";
  try {
    if (enable && Notification.permission !== "granted") {
      const choice = await Notification.requestPermission();
      if (choice !== "granted") {
        if (target.matches(".orderAlerts")) {
          target.remove();
          if (choice === "denied") {
            sessionStorage.removeItem(alertPromptKey());
            await offerOrderAlerts();
          }
        } else {
          await deviceControls();
        }
        return;
      }
    }
    stage = "Notification worker";
    const reg = await notificationWorker();
    stage = "Browser push subscription";
    status.textContent = "Checking this browser’s subscription…";
    let sub = await reg.pushManager.getSubscription();
    if (enable) {
      if (sub && !matchesPushKey(sub)) {
        await api("unsubscribe", subscriptionFields(sub));
        await sub.unsubscribe();
        sub = null;
      }
      if (!sub)
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: data.pushKey,
        });
      stage = "Saving this device";
      status.textContent = "Registering alerts with the shop…";
      const { device } = await api("subscribe", subscriptionFields(sub));
      data.deviceIds = [...new Set([...(data.deviceIds || []), device])];
      localStorage.setItem(deviceKey(), String(user.id));
    } else {
      if (sub) {
        stage = "Removing this device";
        const { device } = await api("unsubscribe", subscriptionFields(sub));
        data.deviceIds = data.deviceIds?.filter((id) => id !== device);
        await sub.unsubscribe();
      }
      localStorage.removeItem(deviceKey());
    }
    if (owner && data.pushTargets) {
      data.pushTargets = data.pushTargets.filter((t) => t.id !== user.id);
      if (data.deviceIds?.length)
        data.pushTargets.push({
          id: user.id,
          name: user.name,
          role: "owner",
          devices: data.deviceIds.length,
        });
      if ($("#pushTests")) $("#pushTests").innerHTML = pushTestPanel();
    }
    if (target.matches(".orderAlerts")) {
      target.innerHTML =
        icon("bell") +
        '<b role="status">Order alerts are on for this device.</b>';
      setTimeout(() => target.remove(), 3500);
      return;
    }
    await deviceControls();
    const result = target.querySelector('[role="status"]');
    if (result)
      result.textContent = enable
        ? "Device alerts enabled."
        : "Device alerts turned off.";
  } catch (e) {
    status.textContent =
      stage + " · " + (e.message || "Device alerts unavailable.");
  } finally {
    button.disabled = false;
  }
}
async function detachDevice() {
  if (!localStorage.getItem(deviceKey())) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("./");
    if (reg?.scope !== new URL("./", location.href).href) return;
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await api("unsubscribe", subscriptionFields(sub));
      await sub.unsubscribe();
    }
  } catch {}
  localStorage.removeItem(deviceKey());
}

navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data === "open-notices" && user) refresh("notices");
});

async function readOrderUpdates(orderId) {
  const state = data;
  const rows = state.inbox?.rows;
  if (!rows?.some((n) => n.order_id === orderId && !n.seen)) return;
  try {
    const box = await api("readOrderAlerts", {
      id: orderId,
      through: rows[0].id,
    });
    if (state === data) applyInbox(box);
  } catch {}
}
