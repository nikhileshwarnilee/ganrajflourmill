const portalLinks = [
  ["overview", "All", "Overview"],
  ["notices", "bell", "Notifications"],
  ["orders", "bag", "Orders"],
  ["kitchen", "box", "Preparation"],
  ["issues", "alert", "Cancellations & retries"],
  ["dispatch", "truck", "Dispatch"],
  ["cash", "wallet", "Collections"],
  ["products", "box", "Products"],
  ["customers", "user", "Customers"],
  ["reports", "chart", "Reports"],
  ["settings", "settings", "Store settings"],
];
function portalPages() {
  return {
    account,
    invoice: invoicePage,
    notices,
    invoiceSettings,
    noticeSettings,
    kitchen,
    production,
    routes,
    round: roundPage,
    issues,
    cancelPolicy,
    timingSettings,
    changeEta,
    reports,
    performance: performancePage,
    dispatch,
    cash,
    orders,
    order: orderPage,
    action: reviewAction,
    overview,
    receipt,
    products,
    categories: masterPage,
    units: masterPage,
    edit,
    settings,
    appearance,
    banners,
    areas,
    pickupRules,
    collectionRules,
    smtp: emailSettings,
    policies: pageSettings,
    payments,
    team,
    addDriver,
    editDriver,
    deleteDriver,
    customers,
    block,
    archive,
    remove: archiveReview,
  };
}
function dispatch() {
  return (
    head("Dispatch", btn("Refresh", "refresh()", "outline")) +
    '<div class="tools">' +
    href("routes", icon("pin") + "Assign by area", "primary") +
    href("round", icon("truck") + "Track routes", "outline") +
    href("team", icon("team") + "Reassign all", "outline") +
    "</div>" +
    activeSummary() +
    dispatchBoard()
  );
}
function stat(k, v, i, to) {
  return href(
    to,
    `<i>${icon(i)}</i><small>${k}</small><strong>${v}</strong>`,
    "stat",
  );
}
function overview() {
  const delivered = reportTrips(data.orders.filter(genuineOrder));
  let revenue = delivered.reduce((a, o) => a + o.total, 0);
  let low = data.products.filter((p) => p.active && !p.available);
  let open = data.orders.filter(live);
  let sales = {};
  for (let o of delivered)
    for (let p of items(o))
      sales[p.name] = (Number(sales[p.name]) || 0) + p.qty;
  return (
    head("Overview", href("edit", icon("plus") + "Add product", "primary")) +
    launchChecklist() +
    operationsBanner() +
    activeSummary() +
    (data.orders.some(needsAttention)
      ? href(
          "issues",
          data.orders.filter(needsAttention).length +
            " cancellations, refunds & retries →",
          "outline",
        )
      : "") +
    (data.orders.some((o) => o.status === "UPI pending")
      ? href(
          "orders/12",
          "Review UPI payments (" +
            data.orders.filter((o) => o.status === "UPI pending").length +
            ") →",
          "link",
        )
      : "") +
    `<div class="stats">${stat("Delivered sales", money(revenue), "chart", "reports/sales/all")}${stat("Active orders", open.length, "bag", "orders/10")}${stat("New orders", open.filter((o) => o.status === "Placed").length, "clock", "orders/1")}${stat("Out of stock", low.length, "box", "products/1")}</div>
 <div class="panel"><div class="row"><h2>Recent orders</h2>${href("orders", "All orders " + icon("arrow"), "link")}</div>${orderRows(data.orders.slice(0, 5))}</div>
 <div class="duo">${panel(
   "Unavailable packs",
   low.length
     ? low
         .slice(0, 8)
         .map((p) =>
           href(
             "edit/" + (p.parent || p.id),
             esc(p.name) + " · " + esc(p.pack) + badge("Out of stock"),
             "line",
           ),
         )
         .join("")
     : "<p>All visible packs are available.</p>",
 )}
 ${panel(
   "Best sellers",
   Object.entries(sales)
     .sort((a, b) => b[1] - a[1])
     .slice(0, 6)
     .map(([n, v]) => `<div class="line">${esc(n)}<b>${v} sold</b></div>`)
     .join("") ||
     "<p>Product rankings will appear after your first delivery.</p>",
 )}</div>`
  );
}
async function reconcile() {
  await api("reconcile", { id });
  await refresh("order/" + id);
}
function driverOptions(current = null, counts = false) {
  const active = data.riders.filter((r) => r.active);
  const selected =
    current === "" || active.some((r) => r.id == current)
      ? current
      : data.defaultRider;
  return active
    .map(
      (r) =>
        `<option value="${r.id}" ${selected == r.id ? "selected" : ""}>${esc(r.name)}${counts ? " · " + data.orders.filter((o) => o.rider === r.id && live(o)).length + " active" : ""}</option>`,
    )
    .join("");
}
function team() {
  return (
    back("settings", "Store settings") +
    head(
      "Delivery team",
      href("addDriver", icon("plus") + "Add driver", "primary"),
    ) +
    panel(
      "Default driver",
      form(
        "defaultDriver",
        `<label>Preselect for new assignments<select name="driverPreference"><option value="auto" ${data.driverPreference === "auto" ? "selected" : ""}>Auto · if only one driver</option><option value="0" ${data.driverPreference === 0 ? "selected" : ""}>No default</option>${driverOptions(data.driverPreference === "auto" ? "" : data.driverPreference)}</select></label><small>You can change the driver before confirming each assignment. Saving this preference leaves existing orders unchanged.</small>`,
        "Save default driver",
      ),
    ) +
    (data.riders.map(driverCard).join("") || empty("No delivery staff yet"))
  );
}
function driverCard(r) {
  const orders = data.orders.filter(
    (o) =>
      o.rider === r.id &&
      (live(o) ||
        ["Scheduled", "Cancellation requested", "Delivery failed"].includes(
          o.status,
        )),
  );
  const transit = orders.filter((o) => o.status === "Out for delivery");
  const other = data.riders.filter((d) => d.active && d.email && d.id !== r.id);
  const batch = orders.map((o) => [
    o.id,
    o.status,
    o.case_version,
    o.door_at,
    o.run_no,
  ]);
  return (
    '<section class="panel driverCard"><div class="line"><div><b>' +
    esc(r.name) +
    "</b> " +
    (data.defaultRider === r.id ? badge("Default") : "") +
    "<small>" +
    esc(r.email || "Awaiting setup") +
    "</small></div>" +
    badge(r.active ? "Active" : "Disabled") +
    href("editDriver/" + r.id, "Edit", "outline") +
    btn(
      r.active ? "Disable" : "Enable",
      "toggleDriver(" + r.id + ")",
      "outline",
    ) +
    href("deleteDriver/" + r.id, "Delete", "danger") +
    "</div>" +
    (orders.length
      ? "<details><summary>" +
        orders.length +
        " open · " +
        transit.length +
        " on the road</summary>" +
        orderRows(orders) +
        "</details>" +
        (other.length
          ? form(
              "reassignAll",
              hidden("id", r.id) +
                hidden("batch", JSON.stringify(batch)) +
                '<label>Transfer all open orders to<select name="target" required><option value="">Choose driver</option>' +
                other
                  .map(
                    (d) =>
                      '<option value="' +
                      d.id +
                      '">' +
                      esc(d.name) +
                      " · " +
                      esc(d.email) +
                      "</option>",
                  )
                  .join("") +
                "</select></label>" +
                (transit.length
                  ? '<label><input type="checkbox" name="handover" required> I handed over the collected packs for ' +
                    transit.map((o) => "#" + o.id).join(", ") +
                    ". They will appear in the new driver’s vehicle.</label>"
                  : ""),
              "Reassign all (" + orders.length + ")",
            )
          : "<small>Add or enable another driver to transfer these orders.</small>")
      : "<small>No open orders</small>") +
    "</section>"
  );
}
function editDriver() {
  const r = data.riders.find((d) => d.id === id);
  return (
    back("team", "Delivery team") +
    (r
      ? panel(
          "Edit driver",
          form(
            "editDriver",
            hidden("id", id) +
              input("name", "Full name", "text", r.name) +
              input("email", "Email address", "email", r.email || "") +
              newPassField(!r.email) +
              "<small>Changing email or password signs the driver out. A new email needs verification for email alerts.</small>",
            "Save driver",
          ),
        )
      : empty("Driver no longer on the team"))
  );
}
function driverAssignments(driverId) {
  return data.orders.filter(
    (o) =>
      o.rider === driverId &&
      (live(o) || ["Scheduled", "Cancellation requested"].includes(o.status)),
  );
}
function deleteDriver() {
  const r = data.riders.find((row) => row.id === id);
  const backLink = back("team", "Delivery team");
  if (!r) return backLink + empty("Driver no longer on the team");
  const open = driverAssignments(id);
  const due = sum(
    collected().filter(
      (o) => o.rider === id && !o.demo && cashPayment(o) && !o.settled_at,
    ),
  );
  return (
    backLink +
    head("Delete driver") +
    panel(
      esc(r.name),
      "<p>" +
        esc(r.email || "Account not activated") +
        "</p>" +
        "<p>Access will end immediately. Past deliveries, reports and payments will keep this driver's name. The email will stay reserved for this record.</p>" +
        (due
          ? "<p>" +
            href(
              "cash",
              money(due) + " cash outstanding · View collections",
              "link",
            ) +
            ". You can still record receipts after deletion.</p>"
          : "") +
        (open.length
          ? "<p>Reassign or finish these orders before deleting this driver.</p>" +
            orderRows(open)
          : form(
              "deleteDriver",
              hidden("id", id) +
                '<label><input type="checkbox" required> Remove this driver permanently from the team</label>',
              "Delete driver",
            )) +
        href("team", "Cancel", "outline"),
    )
  );
}
function addDriver() {
  return (
    back("team", "Delivery team") +
    panel(
      "New delivery person",
      form(
        "rider",
        input("name", "Full name") +
          input("email", "Email", "email") +
          input("password", "Password · 10+ characters", "password"),
        "Create login",
      ),
    )
  );
}
async function toggleDriver(id) {
  await api("toggle", { id });
  await refresh();
}
function appearance() {
  const f = (k, l, t = "text", req = true) =>
    t === "area" ? area(k, l, s[k], req) : input(k, l, t, s[k], req);
  return (
    back("settings", "Store settings") +
    head(
      "Brand & colours",
      '<a class="outline" href="../" target="_blank" rel="noopener">View shop ' +
        icon("arrow") +
        "</a>",
    ) +
    form(
      "appearance",
      panel(
        "Brand & colours",
        f("brand", "Shop name (optional)", "text", false) +
          `<label><input type="checkbox" name="hideBrand" ${s.hideBrand ? "checked" : ""}> Hide shop name beside the logo</label>
          <small>Show only the uploaded logo on the website and both staff panels. Without a logo, the shop name appears instead.</small>` +
          '<div class="flex">' +
          f("color", "Buttons", "color") +
          f("accent", "Headline", "color") +
          f("background", "Banner", "color") +
          '</div><div class="duo">' +
          input("logo", "Logo · up to 2 MB", "file", "", false) +
          "</div>" +
          `<label>Logo size<select name="logoSize" onchange="document.querySelector('.logoSample')?.setAttribute('data-size',this.value)">${[
            ["compact", "Compact"],
            ["auto", "Automatic · fit the screen"],
            ["large", "Large"],
          ]
            .map(
              ([size, label]) =>
                `<option value="${size}" ${size === (s.logoSize || "auto") ? "selected" : ""}>${label}</option>`,
            )
            .join("")}</select></label>
          ${s.logo ? `<div class="logoSample" data-size="${esc(s.logoSize || "auto")}"><img src="${esc(s.logo)}" alt="Current logo preview"></div>` : ""}` +
          (s.logo
            ? '<label><input type="checkbox" name="remove_logo"> Restore original mark</label>'
            : ""),
      ),
      "Save brand & colours",
    )
  );
}
function operationsBanner() {
  const queue = data.orders.filter((o) =>
    ["Placed", "Preparing"].includes(o.status),
  );
  const pending = sum(
    collected().filter((o) => !o.demo && cashPayment(o) && !o.settled_at),
  );
  return `<section class="ops"><div><span>${icon("truck")} Delivery desk</span><h2>${queue.length ? queue.length + " order" + (queue.length === 1 ? "" : "s") + " to prepare" : "No orders waiting for preparation"}</h2><p>${pluralCount(data.riders.filter((r) => r.active).length, "active driver")} · ${money(pending)} cash pending</p></div>
 ${data.riders.some((r) => r.active) ? href("kitchen", "Open preparation " + icon("arrow"), "outline") : href("addDriver", icon("plus") + "Add delivery person", "outline")}</section>`;
}
function receipt() {
  const o = collected().find(
    (o) => o.id === id && cashPayment(o) && !o.settled_at,
  );
  return (
    back("cash", "Collections") +
    (o
      ? panel(
          "Cash receipt · Order #" + (o.order_id || id),
          paymentProof({ ...o, id: o.order_id || id }) +
            `<p>Confirm only after you receive ${money(o.total)} from ${esc(o.driver)}.</p>${btn("Confirm receipt of " + money(o.total), "recordCash()")}`,
        )
      : empty("No pending collection"))
  );
}
async function recordCash() {
  await api(id < 0 ? "settleRun" : "settle", { id: Math.abs(id) });
  await refresh("cash", "Cash receipt recorded");
}

function payments() {
  const g = data.gateway;
  const modes = {
    off: "Off",
    test: "Razorpay Test Mode",
    live: "Razorpay Live Mode",
  };
  return (
    back("settings", "Store settings") +
    head("Checkout payments") +
    form(
      "payments",
      panel(
        "Checkout payment options",
        '<label><input name="cod" type="checkbox" ' +
          (g.cod ? "checked" : "") +
          "> Offer pay on delivery at checkout</label>" +
          '<label>Online checkout<select name="mode" onchange="paymentFields(this.value)">' +
          Object.entries(modes)
            .map(
              ([k, label]) =>
                '<option value="' +
                k +
                '" ' +
                (g.mode === k ? "selected" : "") +
                ">" +
                label +
                "</option>",
            )
            .join("") +
          "</select></label>",
      ) +
        panel(
          "Manual UPI",
          `<p>When Razorpay is off, enter a payment destination to offer UPI alongside COD. Upload your own matching QR. Existing orders retain their payment details.</p>
 <div class="duo">${input("upiPhone", "UPI mobile number", "tel", g.upi.phone || "", false)}${input("upiId", "UPI ID", "text", g.upi.upiId || "", false)}</div>
 ${input("upiQr", "UPI QR image · up to 2 MB", "file", "", false)}
 ${g.upi.qr ? `<div class="payBox"><img src="../${esc(g.upi.qr)}" alt="Current QR"><label><input type="checkbox" name="clearQr"> Remove QR</label></div>` : ""}
`,
        ) +
        '<div id="paymentFields">' +
        paymentDetails(g.mode) +
        "</div>",
      "Save payment settings",
    )
  );
}
function paymentFields(mode) {
  $("#paymentFields").innerHTML = paymentDetails(mode);
}
function paymentDetails(mode) {
  if (mode === "off")
    return "<p>Customers can use COD and configured manual UPI.</p>";
  const live = mode === "live",
    url = new URL("../api.php?a=hook&mode=" + mode, location.href).href;
  return panel(
    "Razorpay · " + (live ? "Live" : "Test"),
    "<p>" +
      (live
        ? "Real payments. Enable HTTPS, automatic capture and the payment.captured webhook first."
        : "Test payments use Razorpay test keys. Test orders never enter dispatch or sales. Keep pay on delivery enabled.") +
      "</p>" +
      "<p>" +
      (data.gateway[mode]
        ? "Credentials saved. Leave all three fields empty to keep them."
        : "Enter the keys for this mode.") +
      "</p>" +
      input(
        "key",
        "Key ID · rzp_" + mode + "_…",
        "text",
        "",
        false,
        'autocomplete="off"',
      ) +
      input(
        "secret",
        "Key secret",
        "password",
        "",
        false,
        'autocomplete="new-password"',
      ) +
      input(
        "webhook",
        "Webhook secret",
        "password",
        "",
        false,
        'autocomplete="new-password"',
      ) +
      "<p>Webhook URL for payment.captured</p><code>" +
      esc(url) +
      "</code><p>Use a public HTTPS URL for callbacks. Secrets are never shown after saving.</p>",
  );
}
