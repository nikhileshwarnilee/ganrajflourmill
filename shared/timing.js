let timingLoaded = performance.now();
const nowSec = () =>
  data.serverNow + Math.floor((performance.now() - timingLoaded) / 1000);
const istSeconds = (v) =>
  v ? Date.parse(v.replace(" ", "T") + "+05:30") / 1000 : 0;
const istIso = (v) => new Date((v + 19800) * 1000).toISOString();
const istDay = (v) => istIso(v).slice(0, 10);
const istFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const stamp = (v) =>
  istFormat.format(new Date(v * 1000)) +
  (istDay(v).slice(0, 4) !== istDay(nowSec()).slice(0, 4)
    ? " (" + istDay(v).slice(0, 4) + ")"
    : "");
function spanTime(seconds) {
  if (seconds && Math.abs(seconds) < 60) return "under 1m";
  const m = Math.ceil(Math.abs(seconds) / 60),
    h = Math.floor(m / 60),
    d = Math.floor(h / 24);
  return [
    d ? d + "d" : "",
    h % 24 ? (h % 24) + "h" : "",
    m % 60 || !h ? (m % 60) + "m" : "",
  ]
    .filter(Boolean)
    .join(" ");
}
const scoreable = (o) =>
  !!o.timing &&
  (live(o) || ["Scheduled", "Delivery failed", "Delivered"].includes(o.status));
const clockEnd = (o) =>
  o.status === "Delivered" ? istSeconds(o.delivered_at) : nowSec();
function lateLimit() {
  const p = data.timingPolicy;
  return p.red * (p.unit === "days" ? 86400 : 60);
}
function warningStart(due) {
  const p = data.timingPolicy;
  return p.unit === "days"
    ? istSeconds(istDay(due) + "T00:00") - p.warn * 86400
    : due - p.warn * 60;
}
function timingRating(o, original = false) {
  if (!scoreable(o)) return null;
  const t = o.timing,
    end = clockEnd(o),
    done = o.status === "Delivered",
    due = original ? t.original : t.due,
    delta = end - due;
  const color =
    delta >= lateLimit()
      ? "red"
      : delta > 0
        ? "orange"
        : !done && end >= warningStart(due)
          ? "yellow"
          : "green";
  const label =
    delta > 0
      ? spanTime(delta) + " late"
      : done
        ? "On time" + (delta <= -60 ? " · " + spanTime(delta) + " early" : "")
        : delta === 0
          ? "Due now"
          : (color === "yellow" ? "Due soon" : "On track") +
            " · " +
            spanTime(delta) +
            " left";
  return { color, label, delta, due, done, age: end - t.start };
}
const etaBadge = (color, text) =>
  `<span class="etaChip eta-${color}">${text}</span>`;
function clockContent(o, full = false) {
  const t = o.timing;
  if (!t)
    return full && o.status === "Delivered"
      ? "Delivery time was not recorded when this order was placed."
      : "";
  if (["UPI pending", "Awaiting payment"].includes(o.status))
    return (
      etaBadge("grey", "Awaiting payment") +
      "<small>Provisional delivery · " +
      stamp(t.due) +
      " IST</small>"
    );
  if (o.status === "Cancellation requested")
    return etaBadge("grey", "Delivery on hold");
  const r = timingRating(o);
  if (!r) return "";
  const failed = o.status === "Delivery failed",
    changed = t.due !== t.original;
  const projected =
    t.source === "placed" &&
    ((o.status === "Placed" && t.plan.anchor !== "placed") ||
      (o.status === "Preparing" && t.plan.anchor === "ready"));
  const heading = failed
    ? "Missed attempt · target"
    : r.done
      ? "Expected by"
      : projected
        ? "Estimated by"
        : "Deliver by";
  const original = timingRating(o, true);
  let text =
    etaBadge(r.color, r.label) +
    `<small>${!staff && !r.done && !failed ? "Expected by" : heading} <b>${stamp(t.due)}</b> IST</small>`;
  if (staff || full)
    text += `<small>${r.done ? "Delivered in" : "Order age"} ${spanTime(Math.max(0, r.age))}${o.status === "Out for delivery" && o.picked_at ? " · On road " + spanTime(Math.max(0, nowSec() - istSeconds(o.picked_at))) : ""}</small>`;
  if (owner && o.checkpoint) {
    const lag = nowSec() - o.checkpoint;
    const stage = o.status === "Placed" ? "Start prep" : "Finish packing";
    text +=
      lag > 0
        ? '<small class="checkpoint">' +
          stage +
          " · " +
          spanTime(lag) +
          " behind plan</small>"
        : "<small>" + stage + " by " + stamp(o.checkpoint) + "</small>";
  }
  if (staff && o.status === "Ready" && t.ready && !o.run_no && !o.retry_at)
    text +=
      "<small>Waiting for pickup · " +
      spanTime(Math.max(0, nowSec() - t.ready)) +
      "</small>";
  if (changed && (full || staff))
    text += `<small>Original · ${stamp(t.original)} ${original.delta > 0 ? etaBadge(original.color, original.label) : ""}</small>`;
  if (full) {
    if (t.note) text += "<p>" + esc(t.note) + "</p>";
    if (
      projected &&
      !failed &&
      (o.status === "Placed" ||
        (o.status === "Preparing" && t.plan.anchor === "ready"))
    )
      text +=
        "<small>Estimate updates when " +
        (t.plan.anchor === "ready"
          ? "the order is first ready for pickup"
          : "preparation starts") +
        ".</small>";
    if (t.legacy)
      text +=
        "<small>Estimate for an order already open when timing was enabled.</small>";
    if (staff) {
      const points = [
        ["Ordered", t.start],
        ["Preparation", t.prep],
        ["First ready", t.ready],
        ["First pickup", t.pickup],
        ["Delivered", istSeconds(o.delivered_at)],
      ].filter(([, ts]) => ts);
      text += `<div class="etaSteps">${points.map(([k, ts]) => `<div><small>${k}</small><b>${stamp(ts)}</b></div>`).join("")}</div>`;
    }
  }
  return text;
}
function timingStrip(o, full = false) {
  const html = clockContent(o, full);
  return html
    ? `<div class="etaStrip" data-clock="${o.id}" data-full="${Number(full)}">${html}</div>`
    : "";
}
function deliveryClock(o) {
  const body = timingStrip(o, true);
  if (!body) return "";
  const action =
    owner && o.timing && (live(o) || o.status === "Scheduled")
      ? href("changeEta/" + o.id, "Update ETA", "outline")
      : "";
  return `<section class="panel etaPanel"><div class="row"><h2>Delivery time</h2>${action}</div>${body}</section>`;
}
function timingLegend(p = data.timingPolicy) {
  if (p.unit === "days") {
    const days = (n) => n + " day" + (n === 1 ? "" : "s");
    return (
      '<div class="timingLegend">' +
      etaBadge("green", "On track") +
      etaBadge("yellow", p.warn ? days(p.warn) + " before" : "Due today") +
      etaBadge("orange", "Late") +
      etaBadge("red", days(p.red) + " or more late") +
      "</div>"
    );
  }
  return `<div class="timingLegend">${etaBadge("green", "On track")}${etaBadge("yellow", "Due within " + spanTime(p.warn * 60))}${etaBadge("orange", "Late")}${etaBadge("red", spanTime(p.red * 60) + "+ late")}</div>`;
}
function activeSummary() {
  const rows = data.orders.filter(
    (o) => scoreable(o) && o.status !== "Delivered",
  );
  const counts = ["green", "yellow", "orange", "red"].map((key, i) =>
    etaBadge(
      key,
      rows.filter((o) => timingRating(o).color === key).length +
        " " +
        ["on track", "due soon", "late", "very late"][i],
    ),
  );
  return `<div id="timingSummary" class="timingLegend">${counts.join("")}${owner ? href("performance", "Performance →", "link") : ""}</div>`;
}
function tripClock(r) {
  if (!r.due_epoch) return "";
  const delta = istSeconds(r.delivered_at) - r.due_epoch;
  return (
    etaBadge(
      delta <= 0 ? "green" : delta >= lateLimit() ? "red" : "orange",
      delta > 0 ? spanTime(delta) + " late" : "On time",
    ) +
    "<small>Expected by " +
    stamp(r.due_epoch) +
    " IST</small>"
  );
}
function timingFilter(o) {
  const key = $("#urgency")?.value || "";
  if (!key) return true;
  const r = timingRating(o);
  return (
    !!r &&
    (key === "late"
      ? r.delta > 0 && !r.done
      : key === "original"
        ? timingRating(o, true).delta > 0
        : key === r.color && !r.done)
  );
}
function refreshClocks() {
  if (!data || !user || document.hidden) return;
  const byId = new Map(data.orders.map((o) => [o.id, o]));
  for (const el of document.querySelectorAll("[data-clock]")) {
    const o = byId.get(Number(el.dataset.clock));
    if (o) el.innerHTML = clockContent(o, el.dataset.full === "1");
  }
  if ($("#timingSummary")) $("#timingSummary").outerHTML = activeSummary();
  if ($("#urgency")?.value) filterOrders();
  if (
    owner &&
    route === "performance" &&
    $("#reportBody") &&
    !$("#reportBody :focus")
  ) {
    const pos = $(".reportScroll")?.scrollLeft;
    renderReport();
    if (pos && $(".reportScroll")) $(".reportScroll").scrollLeft = pos;
  }
}
setInterval(refreshClocks, 15000);
document.addEventListener("visibilitychange", refreshClocks);

// Keep passive order views in sync without replacing a form, search or in-progress pickup.
function passiveTimingView() {
  return (
    !document.hidden &&
    user &&
    !document.querySelector(
      "main form,main input:focus,main select:focus,main button:disabled,main #rider",
    ) &&
    (["orders", "dispatch", "performance", "round"].includes(route) ||
      (route === "order" && order() && order().status !== "Delivered"))
  );
}
async function syncTimingView() {
  if (!passiveTimingView()) return;
  const path = location.hash,
    before = data;
  try {
    const updated = await api("state");
    if (
      before !== data ||
      path !== location.hash ||
      !passiveTimingView() ||
      updated.me?.id !== user.id
    )
      return;
    const snapshot = (state) =>
      JSON.stringify([
        state.timingPolicy,
        state.orders.map((o) => [
          o.id,
          o.timing,
          o.status,
          o.rider,
          o.work,
          o.case_version,
          o.refund_state,
          o.upi_ref,
          o.paid,
        ]),
      ]);
    if (snapshot(updated) === snapshot(before)) {
      data.serverNow = updated.serverNow;
      timingLoaded = performance.now();
      refreshClocks();
      return;
    }
    const position = window.scrollY,
      filters = ["query", "byField", "urgency", "status"].map((key) => [
        key,
        $("#" + key)?.value,
      ]);
    await loadState(updated);
    render();
    for (const [key, v] of filters)
      if (v !== undefined && $("#" + key)) $("#" + key).value = v;
    if ($("#orders") && $("#status")) filterOrders();
    if ($("#filteredBoard")) filterBoard();
    window.scrollTo(0, position);
  } catch {
    // The next interval retries. Keep the last known order and show an explicit warning.
    if (path === location.hash && $("#message"))
      $("#message").textContent =
        "Could not check for updates. Showing the last saved delivery times.";
  }
}
setInterval(syncTimingView, 60000);
