const stages = [
  "Placed",
  "Preparing",
  "Ready",
  "Out for delivery",
  "Delivered",
];
const live = (o) => stages.slice(0, 4).includes(o.status);
const items = (o) => JSON.parse(o.items);
const order = () => data.orders.find((o) => o.id === id);
const date = (o) =>
  new Date(o.created.replace(" ", "T")).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const badge = (status) =>
  `<span data-state="${esc(status)}" class="badge ${["Delivered", "Active", "Paid", "Received"].includes(status) ? "green" : ["Placed", "Awaiting payment", "Ready"].includes(status) ? "gold" : ""}">${esc(status)}</span>`;
function orderRows(list) {
  return (
    list
      .map((o) =>
        href(
          "order/" + o.id,
          `<div><b>#${o.id} · ${esc(o.recipient)}</b><small>${date(o)}${o.demo ? " · Demo" : ""}</small><small>${readiness(o)}${o.status === "Scheduled" ? esc(o.retry_at) : ""}</small>${timingStrip(o)}${o.destination ? `<small>${esc(o.destination.area)} · ${esc(o.destination.pin)}</small>` : ""}</div><div>${money(o.total)}<small>${o.method} · ${paymentText(o)}</small></div>${badge(orderStatus(o))}${icon("arrow")}`,
          "orderRow",
        ),
      )
      .join("") || empty("No matching orders")
  );
}
function orders() {
  if (!user)
    return empty(
      "No orders on this device",
      href("login/2", "Sign in to view orders", "primary"),
    );
  const statuses = [
    "All",
    ...stages,
    "Awaiting payment",
    "Cancelled",
    "Expired",
    "Payment review",
    "Active",
    "Test complete",
    "UPI pending",
    "Cancellation requested",
    "Delivery failed",
    "Scheduled",
  ];
  return (
    head(
      owner ? "Orders" : driver ? "Delivery history" : "My orders",
      btn("Refresh", "refresh()", "outline"),
    ) +
    (!staff
      ? href(
          "notices",
          icon("bell") + " Notifications " + alertBadge(),
          "outline",
        )
      : "") +
    (user.role === "guest"
      ? "<p>Guest orders are available during this browser session. Save your order number.</p>"
      : "") +
    (!staff
      ? customerOrderList()
      : (owner ? activeSummary() : "") +
        `${searchFields("filterOrders")}<div class="tools"><select id="status" aria-label="Filter status" onchange="filterOrders()">${statuses.map((v, i) => `<option ${id === i ? "selected" : ""}>${v}</option>`).join("")}</select><select id="urgency" aria-label="Filter by timing" onchange="filterOrders()"><option value="">All delivery times</option><option value="late">Open · late</option><option value="red">Open · very late</option><option value="yellow">Open · due soon</option><option value="green">Open · on track</option><option value="original">Missed original estimate</option></select></div>
 <div class="panel" id="orders">${orderRows(data.orders.filter((o) => (id === 10 ? live(o) : !id || o.status === statuses[id])))}</div>`)
  );
}
const customerStatuses = {
  "All orders": () => true,
  "In progress": (o) =>
    live(o) || ["Delivery failed", "Scheduled"].includes(o.status),
  "Payment pending": (o) =>
    ["Awaiting payment", "Payment review", "UPI pending"].includes(o.status),
  Delivered: (o) => o.status === "Delivered",
  "Cancellations & refunds": (o) =>
    !!o.refund_state ||
    ["Cancellation requested", "Cancelled", "Expired"].includes(o.status),
};
function customerOrderList() {
  return (
    '<div class="tools customerFilters"><input type="search" id="query" aria-label="Search by order number or product" placeholder="Order number or product" oninput="filterOrders()">' +
    '<select id="status" aria-label="Order status" onchange="filterOrders()">' +
    Object.keys(customerStatuses)
      .map((label) => "<option>" + label + "</option>")
      .join("") +
    '</select></div><div class="panel" id="orders">' +
    orderRows(data.orders) +
    "</div>"
  );
}
function filterOrders() {
  if (!staff) {
    const q = $("#query").value.trim().toLowerCase();
    const include = customerStatuses[$("#status").value];
    $("#orders").innerHTML = orderRows(
      data.orders.filter(
        (o) =>
          include(o) &&
          (!q ||
            "#" + o.id === q ||
            String(o.id).includes(q) ||
            items(o).some((p) =>
              (p.name + " " + p.pack).toLowerCase().includes(q),
            )),
      ),
    );
    return;
  }
  const st = $("#status").value;
  $("#orders").innerHTML = orderRows(
    data.orders.filter(
      (o) =>
        (st === "All" || o.status === st || (st === "Active" && live(o))) &&
        matchesOrder(o) &&
        timingFilter(o),
    ),
  );
}
function orderPage() {
  const o = order();
  if (!o) return empty("Order unavailable", href("orders", "My orders"));
  const st = o.status;
  let actions = "";
  if (owner && st === "Placed")
    actions += btn("Start preparing", "advance('Preparing')");
  if (owner && st === "Preparing" && !data.riders.some((r) => r.active))
    actions += href("addDriver", "Add a delivery person", "primary");
  else if (owner && ["Preparing", "Ready"].includes(st))
    actions +=
      `<label>Delivery person<select id="rider"><option value="">Select a driver</option>${driverOptions(o.rider, true)}</select></label>` +
      btn(
        st === "Ready"
          ? o.rider
            ? "Reassign"
            : "Assign driver"
          : o.work.every((v) => ["Preparing", "Delivered"].includes(v))
            ? "Mark ready & assign"
            : "Assign driver for later",
        "advance('Ready')",
      );

  if (driver && st === "Ready")
    actions += btn("Pick up order", "advance('Out for delivery')");
  if (driver && st === "Out for delivery")
    actions += href(
      "action/" + id + "/deliver",
      "Complete delivery",
      "primary",
    );
  if (st === "Awaiting payment")
    actions += owner
      ? href("action/" + id + "/release", "Review payment", "outline")
      : btn("Pay now", "pay(id)");
  if (!staff && st !== "Awaiting payment")
    actions += btn("Buy again", "reorder()", "outline");
  if (st === "Payment review")
    actions +=
      "<p>Payment received after expiry. Contact the shop for fulfilment or refund.</p>";
  return (
    back(
      driver ? "dispatch" : "orders",
      driver ? "My deliveries" : "All orders",
    ) +
    head("Order #" + id + (o.demo ? " · Demo" : ""), badge(orderStatus(o))) +
    (o.method === "Razorpay Test"
      ? "<p>Test only · No real charge or delivery.</p>"
      : "") +
    `<p>${esc(o.created)} · ${o.method} · ${paymentText(o)}</p>
 ${stages.includes(st) ? `<div class="progress">${stages.map((v, i) => `<span class="${i <= stages.indexOf(st) ? "done" : ""}">${icon(i <= stages.indexOf(st) ? "tick" : "clock")}${v === "Ready" && st === "Ready" ? orderStatus(o) : v}</span>`).join("")}</div>` : ""}
 ${driver ? "" : invoiceLinks(o)}${deliveryClock(o)}${caseSummary(o)}${upiView(o)}${deliverySummary(o)}${workView(o)}
 <div class="duo">${panel(
   "Order summary",
   items(o)
     .map(
       (p, index) =>
         `<div class="line"><div>${esc(p.name)}<small>${live(o) || (o.status === "Cancelled" && o.run_no) ? o.work[index] + " · " : ""}${p.qty} × ${esc(p.pack)} · ${money(p.price)}</small></div><b>${money(p.qty * p.price)}</b></div>`,
     )
     .join("") +
     '<p class="row">Delivery <b>' +
     money(o.fee) +
     '</b></p><h3 class="row">Order total <span>' +
     money(o.total) +
     "</span></h3>" +
     (o.upi_ref && o.paid
       ? "<small>UPI reference · " + esc(o.upi_ref) + "</small>"
       : "") +
     (o.method === "COD" && o.run_no && live(o) && !driver
       ? '<p class="row">Remaining balance <b>' +
         money(
           o.total -
             data.runs
               .filter((r) => r.order_id === o.id)
               .reduce((n, r) => n + r.total, 0),
         ) +
         "</b></p>"
       : "") +
     (owner && o.gateway
       ? "<small>" + esc(o.gateway) + " " + esc(o.payment) + "</small>"
       : ""),
 )}
 ${panel("Delivery details", `<h3>${esc(o.recipient)}</h3>${addressDisplay(o)}${o.phone && !o.demo ? '<a class="link" href="tel:' + o.phone + '">' + o.phone + "</a>" : ""}${timestamps(o)}<p>${o.driver ? "Driver · " + esc(o.driver) : ""}</p>${driver && !o.paid && live(o) ? "<h3>Collect " + money(tripTotal(o)) + " · " + data.collection.methods.join(" / ") + "</h3>" : ""}<div class="actions">${actions}${btn("Refresh", "refresh()", "outline")}</div>`)}</div>`
  );
}
async function advance(status) {
  let rider = $("#rider")?.value || "";
  if (status === "Ready" && !rider)
    return message("Select a delivery person first.", true);
  await api(
    "status",
    status === "Out for delivery"
      ? pickupParams(order())
      : { id, status, rider },
  );
  await refresh("order/" + id, "Order updated");
}
function reviewAction() {
  const o = order(),
    mode = location.hash.split("/")[2];
  if (!o) return empty("Order unavailable");
  if (
    ["deliver", "door"].includes(mode) &&
    driver &&
    o.status === "Out for delivery"
  )
    return deliveryForm(o, mode === "door");
  if (mode !== "release") return casePage(o, mode);
  const title = "Check payment",
    note = "Unpaid orders older than 30 minutes will expire.",
    act = "reconcile()";
  return (
    back("order/" + id, "Return to order") +
    panel(title + " #" + id, `<p>${note}</p>${btn(title, act)}`)
  );
}
function timestamps(o) {
  return ["picked_at", "delivered_at", "settled_at"]
    .map((k, i) =>
      o[k]
        ? `<small>${["Picked up", "Delivered", "Cash received by owner"][i]} · ${esc(o[k])}</small>`
        : "",
    )
    .join("");
}

function paymentProof(o) {
  if (!owner || !o.proof_count) return "";
  return (
    '<div class="proofs">' +
    Array.from({ length: o.proof_count }, (_, i) => {
      const src =
        "../api.php?portal=owner&a=proof&id=" +
        o.id +
        "&run=" +
        (o.run || 0) +
        "&slot=" +
        (i + 1);
      return `<a href="${src}"><img src="${src}" alt="Payment proof ${i + 1}">View photo ${i + 1}</a>`;
    }).join("") +
    "</div>"
  );
}
function deliverySummary(o) {
  if (!staff && o.delivery_code)
    return panel(
      "Delivery OTP",
      `<strong class="otpDigits">${esc(o.delivery_code)}</strong><p>Share this code only with the driver when you receive your order.</p>`,
    );
  if (o.run_no || o.status !== "Delivered") return "";
  return panel(
    "Delivery confirmation",
    `<div class="row"><b>${o.method === "COD" ? "Collected by " + esc(o.collection_method || "Cash") : "Paid online"} · ${money(o.total)}</b>${o.otp_verified ? badge("OTP verified") : o.otp_policy === "Optional" ? badge("OTP skipped") : ""}</div>${paymentProof(o)}`,
  );
}
function deliveryForm(o, fromRoute = false) {
  const c = data.collection,
    cod = o.method === "COD",
    required = o.otp_policy === "Required";
  let fields =
    '<section class="stepBlock"><strong>' +
    icon("box") +
    'Check items</strong><div class="manifest">' +
    labelItems(loadItems(o)) +
    "</div></section>" +
    hidden("origin", fromRoute ? "round" : "dispatch") +
    hidden("version", o.case_version) +
    hidden("run", o.run_no) +
    hidden("id", o.id) +
    hidden("status", "Delivered");
  if (cod) {
    fields += `<section class="stepBlock payStep"><h2>${icon("wallet")}${o.demo ? "Practice amount" : "Collect"} ${money(tripTotal(o))}</h2>
 <label>Collection method<select name="collection" required>${c.methods.length > 1 ? '<option value="">Select how you were paid</option>' : ""}${c.methods.map((v) => "<option>" + v + "</option>").join("")}</select></label>
 ${c.instructions ? `<p class="collectionNote">${esc(c.instructions)}</p>` : ""}
 ${input("proof[]", "Payment photos" + (c.proof ? "" : " (optional)"), "file", "", c.proof, "multiple")}
 <small>Up to 3 JPG, PNG or WebP files. Large photos are resized before upload. Include only the receipt, never card details or a PIN.</small></section>`;
  } else fields += "<h3>Paid online · Nothing to collect</h3>";
  if (o.otp_policy !== "Off") {
    fields +=
      '<section class="stepBlock"><strong>' +
      icon("user") +
      "Verify customer</strong>" +
      input(
        "deliveryCode",
        "Delivery OTP" + (required ? "" : " (optional)"),
        "text",
        "",
        required,
        'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="6-digit code"',
      ) +
      "<small>Ask the customer to open My orders → #" +
      o.id +
      " and tap Refresh.</small></section>";
  }
  fields +=
    "<p>Confirm only after handing over the order" +
    (cod ? " and verifying payment" : "") +
    ".</p>";
  return (
    (fromRoute
      ? back("round", "My route")
      : back("order/" + o.id, "Return to order")) +
    '<div class="narrow">' +
    panel(
      "Delivery #" + o.id + " · " + esc(o.recipient),
      (fromRoute
        ? "<b>" +
          esc(o.address) +
          "</b><p>" +
          esc(o.destination?.instructions || "") +
          "</p>"
        : "") +
        form("status", fields, "Confirm delivery") +
        (fromRoute
          ? href("action/" + o.id + "/fail", "Report failed delivery", "danger")
          : ""),
    ) +
    "</div>"
  );
}

function paymentText(o) {
  if (o.refund_state === "Refunded")
    return o.run_no ? "Part refunded" : "Refunded";
  if (o.refund_due) return "Refund " + money(o.refund_due);
  if (o.status === "Cancelled" && o.run_no) return "Paid for delivered items";
  return o.paid
    ? "Paid"
    : o.run_no
      ? "Part paid"
      : o.status === "Cancelled"
        ? "Cancelled"
        : "Unpaid";
}
