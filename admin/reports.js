// Report dates use the server's Pune timestamps. A completed trip is a sale,
// including trips on orders whose remaining items were subsequently cancelled.
const reportGroups = [
  [
    "Sales & customers",
    [
      [
        "sales",
        "chart",
        "Sales over time",
        "Daily, weekly or monthly sales and delivery fees",
        "Delivery date",
      ],
      [
        "status",
        "sheet",
        "Orders by status",
        "Order counts, original value and delivered value",
        "Order date",
      ],
      [
        "orders",
        "bag",
        "Order register",
        "Order value, current status and pending packs",
        "Order date",
      ],
      [
        "customers",
        "user",
        "Customer purchases",
        "Repeat buyers, delivered orders and spend",
        "Delivery date",
      ],
      [
        "areas",
        "pin",
        "Sales by area & PIN",
        "Local demand, completed trips and fees",
        "Delivery date",
      ],
    ],
  ],
  [
    "Products & preparation",
    [
      [
        "products",
        "box",
        "Product & pack sales",
        "Best sellers by pack size, quantity and value",
        "Delivery date",
      ],
      [
        "categories",
        "All",
        "Category sales",
        "Delivered packs and sales by category",
        "Delivery date",
      ],
      [
        "work",
        "sheet",
        "Preparation & packing",
        "Pending, preparing, packed and out for delivery",
        "Order date",
      ],
      [
        "availability",
        "archive",
        "Catalogue availability",
        "Visible, unavailable and hidden packs",
        "Current catalogue",
      ],
    ],
  ],
  [
    "Payments & refunds",
    [
      [
        "invoices",
        "sheet",
        "Invoice register",
        "Find, download and print issued invoices",
        "Issue date",
      ],
      [
        "methods",
        "wallet",
        "Payment methods",
        "Receipts by checkout method and outstanding refunds",
        "Order date",
      ],
      [
        "payments",
        "wallet",
        "Payment status",
        "Razorpay, UPI and COD by order",
        "Order date",
      ],
      [
        "collections",
        "wallet",
        "Driver collections",
        "Cash awaiting handover, UPI and card receipts",
        "Delivery date",
      ],
      [
        "refunds",
        "alert",
        "Cancellations & refunds",
        "Reasons, cancelled value and refund balances",
        "Order date",
      ],
      [
        "events",
        "sheet",
        "Order activity",
        "Dated history of cancellations, changes and refunds",
        "Event date",
      ],
    ],
  ],
  [
    "Delivery",
    [
      [
        "trips",
        "truck",
        "Delivery register",
        "Each handover, including partial deliveries",
        "Delivery date",
      ],
      [
        "drivers",
        "team",
        "Driver performance",
        "Trips, packs, OTP checks and late deliveries",
        "Delivery date",
      ],
      [
        "failures",
        "alert",
        "Failed deliveries",
        "Reasons, retries and current outcome",
        "Attempt date",
      ],
      [
        "performance",
        "clock",
        "Delivery performance",
        "On-time rates and delays against promised dates",
        "Order date",
      ],
    ],
  ],
];
const reportIndex = new Map(
  reportGroups.flatMap(([, entries]) =>
    entries.map(([key, ...meta]) => [key, meta]),
  ),
);
const genuineOrder = (o) =>
  !o.demo && o.method !== "Razorpay Test" && o.status !== "Test complete";
function reportTrips(orders) {
  const index = new Map(orders.map((o) => [o.id, o]));
  const trips = [];
  for (const r of data.runs) {
    const order = index.get(r.order_id);
    if (order) trips.push({ ...r, order });
  }
  for (const order of orders)
    if (!order.run_no && order.status === "Delivered")
      trips.push({ ...order, order, due_epoch: order.timing?.due });
  return trips;
}
const reportSum = (rows, fn) =>
  rows.reduce((n, r) => n + Number(fn(r) || 0), 0);
const reportDay = (value) => (value || "").slice(0, 10);
function reportGroup(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const k = JSON.stringify(key(row));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(row);
  }
  return [...map.values()];
}
const distinctOrders = (rows) => new Set(rows.map((r) => r.order.id)).size;
const tripPacks = (r) => packs(items(r));
const tripArea = (r) => r.order.destination?.area?.trim() || "Unknown";
const tripPin = (r) => r.order.destination?.pin || "Unknown";
const tripLate = (r) =>
  r.due_epoch && r.delivered_at
    ? istSeconds(r.delivered_at) > r.due_epoch
    : null;
function reportDirectory() {
  const today = istDay(nowSec()),
    orders = data.orders.filter(genuineOrder);
  const trips = reportTrips(orders).filter(
    (r) => reportDay(r.delivered_at) === today,
  );
  return (
    head("Reports", btn("Refresh", "refresh()", "outline")) +
    `<div class="stats">
 ${stat("Ordered today", orders.filter((o) => reportDay(o.created) === today).length, "bag", "reports/orders/today")}
 ${stat("Sales today", money(sum(trips)), "chart", "reports/sales/today")}
 ${stat("Packs delivered today", reportSum(trips, tripPacks), "box", "reports/products/today")}
 ${stat("Trips completed today", trips.length, "truck", "reports/trips/today")}</div>
 <div class="tools settingSearch"><input type="search" aria-label="Search reports" placeholder="Search sales, PIN, refunds…" oninput="filterSettings(this.value)"></div>
 <div class="settingGroups">${reportGroups.map(([title, entries]) => `<section class="settingGroup"><h2>${title}</h2>${entries.map(([key, symbol, label, hint]) => `<a href="#${key === "performance" ? key : "reports/" + key}" data-words="${title}"><i>${icon(symbol)}</i><span><b>${label}</b><small>${hint}</small></span>${icon("arrow")}</a>`).join("")}</section>`).join("")}</div>
 <p id="noSettings" role="status" hidden>No reports match your search.</p>`
  );
}
let reportView;
function reports() {
  const [, key, range] = location.hash.split("/");
  if (!reportIndex.has(key) || key === "performance") {
    reportView = null;
    return reportDirectory();
  }
  if (reportView?.key !== key || reportView.range !== range)
    reportView = {
      key,
      range,
      from:
        range === "all"
          ? ""
          : istDay(nowSec() - (range === "today" ? 0 : 29) * 86400),
      to: range === "all" ? "" : istDay(nowSec()),
      unit: "day",
      search: "",
      sort: -1,
      desc: false,
      page: 0,
    };
  const v = reportView,
    [, title, , basis] = reportIndex.get(key);
  return (
    back("reports", "All reports") +
    head(title, btn("Refresh", "refresh()", "outline")) +
    (key === "availability"
      ? ""
      : `<section class="panel reportOptions noPrint">
 <label>${basis} from<input type="date" value="${v.from}" onchange="changeReport('from',this.value)"></label>
 <label>Through<input type="date" value="${v.to}" onchange="changeReport('to',this.value)"></label>
 ${key === "sales" ? `<label>Group by<select onchange="changeReport('unit',this.value)">${["day", "week", "month"].map((u, i) => `<option value="${u}" ${u === v.unit ? "selected" : ""}>${["Day", "Week from Monday", "Month"][i]}</option>`).join("")}</select></label>` : ""}
 </section><div class="tools noPrint">${[1, 7, 30, 90, 0].map((n) => btn(n === 1 ? "Today" : n ? "Last " + n + " days" : "All dates", "reportRange(" + n + ")", "outline")).join("")}</div>`) +
    `<div class="tools noPrint"><input type="search" aria-label="Search report rows" placeholder="Search" value="${esc(v.search)}" oninput="changeReport('search',this.value)">
 ${btn("Export CSV", "exportReport()", "primary")}${btn("Print", "window.print()", "outline")}</div>
 <section class="panel reportPanel" id="reportResults">${reportResults()}</section>`
  );
}
function reportRange(days) {
  reportView.from = days ? istDay(nowSec() - (days - 1) * 86400) : "";
  reportView.to = days ? istDay(nowSec()) : "";
  reportView.page = 0;
  render();
}
function changeReport(key, value) {
  reportView[key] = value;
  if (key !== "page") reportView.page = 0;
  $("#reportResults").innerHTML = reportResults();
}
function sortReport(column) {
  reportView.desc = reportView.sort === column ? !reportView.desc : false;
  changeReport("sort", column);
}

// Columns prefixed with ₹ are formatted for display and exported as numbers.
function reportData(v) {
  const within = (stamp) => {
    const d = reportDay(stamp);
    return (!v.from || d >= v.from) && (!v.to || d <= v.to);
  };
  const real = data.orders.filter(genuineOrder),
    orders = real.filter((o) => within(o.created));
  const byId = new Map(real.map((o) => [o.id, o]));
  const allTrips = reportTrips(real),
    trips = allTrips.filter((r) => within(r.delivered_at));
  const totals = new Map();
  for (const r of allTrips)
    totals.set(r.order.id, (totals.get(r.order.id) || 0) + r.total);
  const delivered = (o) => totals.get(o.id) || 0;
  const received = (o) =>
    o.method === "COD" ? delivered(o) : o.paid ? o.total : 0;
  const refunded = (o) => (o.refund_state === "Refunded" ? o.refund_due : 0);
  const due = (o) => o.refund_due - refunded(o);
  const table = (headers, rows, add, note = "") => ({
    headers: headers.split("|"),
    rows,
    add,
    note,
  });
  const value = (p) => p.price * p.qty;
  const tripStats = (list) => [
    distinctOrders(list),
    list.length,
    reportSum(list, tripPacks),
    sum(list) - reportSum(list, (r) => r.fee),
    reportSum(list, (r) => r.fee),
    sum(list),
  ];
  const salesColumns = "Orders|Trips|Packs|₹ Products|₹ Fees|₹ Sales";
  switch (v.key) {
    case "sales": {
      const period = (r) =>
        r.delivered_at
          ? periodKey(reportDay(r.delivered_at), v.unit)
          : "Unknown";
      return table(
        "Period|" + salesColumns,
        reportGroup(trips, period)
          .map((list) => [period(list[0]), ...tripStats(list)])
          .sort((a, b) => b[0].localeCompare(a[0])),
        [2, 3, 4, 5, 6],
        "Completed deliveries include partial trips. An order counts once per period. Sales include delivery fees.",
      );
    }
    case "areas":
      return table(
        "Area|PIN|" + salesColumns,
        reportGroup(trips, (r) => [tripArea(r).toLowerCase(), tripPin(r)])
          .map((list) => [
            tripArea(list[0]),
            tripPin(list[0]),
            ...tripStats(list),
          ])
          .sort((a, b) => b[7] - a[7]),
        [2, 3, 4, 5, 6, 7],
      );
    case "customers": {
      const people = new Map(data.customers.map((c) => [c.id, c]));
      return table(
        "Customer|Account|Orders|Packs|₹ Sales|Last delivery",
        reportGroup(trips, (r) => r.order.customer || "order" + r.order.id)
          .map((list) => {
            const o = list[0].order,
              c = people.get(o.customer);
            return [
              c?.name || o.recipient,
              c
                ? (c.role === "guest" ? "Guest " : "Customer ") + "#" + c.id
                : "Unknown",
              distinctOrders(list),
              reportSum(list, tripPacks),
              sum(list),
              list
                .map((r) => reportDay(r.delivered_at))
                .sort()
                .pop(),
            ];
          })
          .sort((a, b) => b[4] - a[4]),
        [2, 3, 4],
        "Grouped by customer account. Separate guest sessions may represent the same buyer.",
      );
    }
    case "categories":
    case "products": {
      const category = v.key === "categories";
      const lines = trips.flatMap((r) =>
        items(r).map((p) => ({ ...p, order: r.order })),
      );
      const labels = (p) =>
        category
          ? [p.category || "Unclassified"]
          : [p.name, p.pack, p.category || "Unclassified"];
      return table(
        (category ? "Category" : "Product|Pack|Category") +
          "|Orders|Packs|₹ Product sales",
        reportGroup(lines, labels)
          .map((list) => [
            ...labels(list[0]),
            distinctOrders(list),
            packs(list),
            reportSum(list, value),
          ])
          .sort((a, b) => b.at(-1) - a.at(-1)),
        category ? [2, 3] : [4, 5],
        "Uses product names, pack sizes and prices at checkout. Delivery fees excluded.",
      );
    }
    case "availability":
      return table(
        "Product|Pack|Category|Availability|₹ Price",
        data.products.map((p) => [
          p.name,
          p.pack,
          p.category,
          !p.active ? "Hidden" : p.available ? "Available" : "Out of stock",
          p.price,
        ]),
        [],
        "Current product list, excluding archived packs.",
      );
    case "work": {
      const lines = orders
        .filter(
          (o) => live(o) || ["Scheduled", "Delivery failed"].includes(o.status),
        )
        .flatMap((o) =>
          orderLines(o).filter(
            (p) => !["Delivered", "Cancelled"].includes(p.stage),
          ),
        );
      return table(
        "Product|Pack|To prepare|Preparing|Packed|On route|Pending packs",
        reportGroup(lines, (p) => [p.name, p.pack]).map((list) => [
          list[0].name,
          list[0].pack,
          ...stages
            .slice(0, 4)
            .map((stage) => packs(list.filter((p) => p.stage === stage))),
          packs(list),
        ]),
        [2, 3, 4, 5, 6],
        "Current outstanding packs for accepted orders. Orders on cancellation hold are excluded.",
      );
    }
    case "orders":
      return table(
        "Order|Placed|Recipient|Area|PIN|Status|Method|Packs|Pending packs|₹ Ordered|₹ Delivered",
        orders.map((o) => [
          o.id,
          o.created,
          o.recipient,
          o.destination?.area,
          o.destination?.pin,
          o.status,
          o.method,
          packs(items(o)),
          live(o) || ["Scheduled", "Delivery failed"].includes(o.status)
            ? packs(notDone(o))
            : 0,
          o.total,
          delivered(o),
        ]),
        [7, 8, 9, 10],
        "All order attempts, including unpaid and cancelled orders. Delivered value includes completed trips to date.",
      );
    case "status":
      return table(
        "Order status|Orders|₹ Ordered|₹ Delivered",
        reportGroup(orders, (o) => o.status).map((list) => [
          list[0].status,
          list.length,
          sum(list),
          reportSum(list, delivered),
        ]),
        [1, 2, 3],
        "Current status of all order attempts, including unpaid and cancelled orders.",
      );
    case "invoices": {
      const deliveries = new Map(
        allTrips.map((r) => [
          r.order.id + "-" + (r.order.run_no ? r.id : 0),
          r,
        ]),
      );
      return table(
        "Invoice|Order|Issued|Recipient|Delivery|₹ Fee|₹ Total",
        data.invoices
          .filter((i) => within(i.issued) && byId.has(i.order_id))
          .map((i) => {
            const r = deliveries.get(i.order_id + "-" + i.run_id);
            return [
              i.number,
              i.order_id,
              i.issued,
              byId.get(i.order_id).recipient,
              r?.delivered_at,
              r?.fee,
              r?.total,
            ];
          }),
        [5, 6],
        "Select an invoice number to view, print or download the original.",
      );
    }
    case "methods":
      return table(
        "Checkout method|Orders|₹ Received|₹ Refunded|₹ Refund open|₹ Retained",
        reportGroup(orders, (o) => o.method).map((list) => [
          list[0].method,
          list.length,
          reportSum(list, received),
          reportSum(list, refunded),
          reportSum(list, due),
          reportSum(list, (o) => received(o) - refunded(o)),
        ]),
        [1, 2, 3, 4, 5],
        "COD includes payments taken by drivers using cash, UPI or card. See Driver collections for the breakdown.",
      );
    case "payments":
      return table(
        "Order|Placed|Method|Order status|₹ Ordered|₹ Received|₹ Refunded|₹ Refund open|₹ Retained|Reference",
        orders.map((o) => [
          o.id,
          o.created,
          o.method,
          o.status,
          o.total,
          received(o),
          refunded(o),
          due(o),
          received(o) - refunded(o),
          o.payment || o.upi_ref,
        ]),
        [4, 5, 6, 7, 8],
        "Current payment status for orders placed in this period. Includes customer payments held by drivers. Retained amounts are before gateway fees and pending refunds.",
      );
    case "collections": {
      const cod = trips.filter((r) => r.order.method === "COD");
      return table(
        "Order|Delivered|Driver|Method|₹ Collected|₹ Cash due|₹ Handed over|Settlement date|Photos",
        cod.map((r) => [
          r.order.id,
          r.delivered_at,
          r.driver,
          r.collection_method || "Cash",
          r.total,
          cashPayment(r) && !r.settled_at ? r.total : 0,
          cashPayment(r) && r.settled_at ? r.total : 0,
          r.settled_at,
          r.proof_count,
        ]),
        [4, 5, 6, 8],
        "Pay-on-delivery receipts by trip. Only cash requires handover to the owner.",
      );
    }
    case "refunds": {
      const reasons = new Map();
      for (const e of data.events)
        if (
          [
            "Order cancelled",
            "Remaining items cancelled",
            "Cancellation requested",
          ].includes(e.kind) &&
          !reasons.has(e.order_id)
        )
          reasons.set(e.order_id, e.note);
      return table(
        "Order|Placed|Status|Reason|₹ Cancelled|Refund status|₹ Refund open|₹ Refunded|Reference",
        orders
          .filter(
            (o) =>
              o.refund_due ||
              ["Cancelled", "Cancellation requested"].includes(o.status),
          )
          .map((o) => [
            o.id,
            o.created,
            o.status,
            reasons.get(o.id),
            o.status === "Cancelled" ? o.total - delivered(o) : 0,
            o.refund_state || "None",
            due(o),
            refunded(o),
            o.refund_ref,
          ]),
        [4, 6, 7],
        "Cancelled value excludes delivered items. Requests awaiting approval are shown separately from confirmed cancellations.",
      );
    }
    case "events":
    case "failures": {
      const failed = v.key === "failures";
      return table(
        "Order|Event time|Event|Note|Recorded by|Current status|Retry at",
        data.events
          .filter(
            (e) =>
              byId.has(e.order_id) &&
              within(e.stamp) &&
              (!failed || e.kind === "Delivery failed"),
          )
          .map((e) => {
            const o = byId.get(e.order_id);
            return [
              o.id,
              e.stamp,
              e.kind,
              e.note,
              e.role || "System",
              o.status,
              o.retry_at,
            ];
          }),
        [],
        failed
          ? "Each failed attempt counts separately, even if delivery later succeeded."
          : "Recorded order events, most recent first.",
      );
    }
    case "trips":
      return table(
        "Order|Delivered|Driver|Area|Packs|₹ Fee|₹ Total|Timing|OTP",
        trips.map((r) => [
          r.order.id,
          r.delivered_at,
          r.driver,
          tripArea(r),
          tripPacks(r),
          r.fee,
          r.total,
          tripLate(r) === null ? "Unknown" : tripLate(r) ? "Late" : "On time",
          r.otp_verified ? "Verified" : r.otp_policy,
        ]),
        [4, 5, 6],
        "One row per delivery. Timing uses the deadline recorded for each trip.",
      );
    case "drivers":
      return table(
        "Driver|ID|Trips|Packs|On time|Late|No ETA|OTPs verified|₹ Delivered",
        reportGroup(trips, (r) => r.rider).map((list) => [
          list[0].driver || "Unknown",
          list[0].rider,
          list.length,
          reportSum(list, tripPacks),
          ...[false, true, null].map(
            (flag) => list.filter((r) => tripLate(r) === flag).length,
          ),
          reportSum(list, (r) => r.otp_verified),
          sum(list),
        ]),
        [2, 3, 4, 5, 6, 7, 8],
        "Counts completed trips. Delivery performance measures final order completion.",
      );
  }
}

function reportResults() {
  const v = reportView;
  v.output = null;
  if (v.from && v.to && v.from > v.to)
    return empty("Choose a start date before the end date.");
  const { headers, rows, add, note } = reportData(v);
  const words = v.search.trim().toLowerCase().replace(/^#/, "").split(/\s+/);
  const results = rows.filter((row) => {
    const text = row.join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const collator = new Intl.Collator("en-IN", {
    numeric: true,
    sensitivity: "base",
  });
  if (v.sort >= 0)
    results.sort((a, b) => {
      const x = a[v.sort],
        y = b[v.sort];
      return (
        (v.desc ? -1 : 1) *
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : collator.compare(x ?? "", y ?? ""))
      );
    });
  const basis = reportIndex.get(v.key)[3];
  const range =
    v.key === "availability"
      ? basis
      : basis +
        " · " +
        (v.from || "Start") +
        " to " +
        (v.to || "Latest") +
        " IST";
  const total = headers.map((_, i) =>
    i === 0 ? "Total" : add.includes(i) ? reportSum(results, (r) => r[i]) : "",
  );
  const summary = `<h2>${esc(range)}</h2>${v.search ? `<small>Filter · ${esc(v.search)}</small>` : ""}<p>${esc(note)} Demo and test orders excluded.</p>`;
  if (!results.length)
    return (
      summary +
      empty(
        rows.length
          ? "No matching rows. Try another search."
          : "No records for this period.",
      )
    );
  v.output = { headers, results, total: add.length ? total : null };
  const perPage = 50;
  v.page = Math.min(v.page, Math.floor((results.length - 1) / perPage));
  const start = v.page * perPage;
  const shown = results.slice(start, start + perPage);
  return (
    summary +
    `<div class="reportTotals">${add.map((i) => `<div><small>${headers[i].replace("₹ ", "")}</small><strong>${headers[i].startsWith("₹") ? money(total[i]) : total[i]}</strong></div>`).join("")}</div>` +
    `<div class="row"><b>${start + 1}–${start + shown.length} of ${results.length} rows</b>
 <div class="flex">${start ? btn("Previous", "changeReport('page'," + (v.page - 1) + ")", "outline") : ""}${start + perPage < results.length ? btn("Next", "changeReport('page'," + (v.page + 1) + ")", "outline") : ""}</div></div>
 <div class="reportScroll"><table><thead><tr>${headers.map((h, i) => `<th scope="col"><button onclick="sortReport(${i})">${esc(h)} ${v.sort === i ? (v.desc ? "↓" : "↑") : "↕"}</button></th>`).join("")}</tr></thead>
 <tbody>${reportRows(shown, headers)}</tbody>${add.length ? "<tfoot>" + reportRows([total], headers) + "</tfoot>" : ""}</table></div>
 <small>Totals, CSV and print include all matching rows. Select a column heading to sort.</small>`
  );
}
function reportRows(rows, headers) {
  const numbers =
    headers[0] === "Invoice"
      ? new Map(data.invoices.map((r) => [r.number, r.id]))
      : null;
  return rows
    .map(
      (row) =>
        "<tr>" +
        row
          .map((cell, i) => {
            const text =
              cell == null || cell === ""
                ? "—"
                : headers[i].startsWith("₹")
                  ? money(cell)
                  : esc(cell);
            return (
              "<td>" +
              (i === 0 && numbers?.has(cell)
                ? href("invoice/" + numbers.get(cell), text, "link")
                : headers[i] === "Order" && typeof cell === "number"
                  ? href("order/" + cell, "#" + text, "link")
                  : text) +
              "</td>"
            );
          })
          .join("") +
        "</tr>",
    )
    .join("");
}
function exportReport() {
  const v = reportView;
  if (!v.output) return message("No rows to export.", true);
  const { headers, results, total } = v.output;
  const quote = (value) => {
    let text = String(value ?? "");
    if (typeof value === "string" && /^\s*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const csv = [headers, ...results, ...(total ? [total] : [])]
    .map((row) => row.map(quote).join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download =
    [
      v.key,
      v.key === "sales" ? v.unit : "",
      v.key === "availability" ? istDay(nowSec()) : v.from || "start",
      v.to,
    ]
      .filter(Boolean)
      .join("-") + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
window.addEventListener("beforeprint", () => {
  if (route !== "reports" || !reportView?.output) return;
  const { results, headers } = reportView.output;
  $("#reportResults tbody").innerHTML = reportRows(results, headers);
  $("#reportResults .row").textContent = results.length + " matching rows";
});
window.addEventListener("afterprint", () => {
  if (route === "reports" && reportView && $("#reportResults"))
    $("#reportResults").innerHTML = reportResults();
});
