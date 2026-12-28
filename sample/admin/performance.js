function timingSettings() {
  const saved = data.timingPolicy;
  const legacy = saved.unit !== "days";
  const p = legacy
    ? { ...saved, queue: 0, prep: 0, travel: 1, warn: 0, red: 1 }
    : saved;
  const days = (key, label) =>
    input(
      key,
      label + " · days",
      "number",
      p[key],
      true,
      'step="1" max="365" oninput="previewTiming()"',
    ).replace('min="0"', key === "red" ? 'min="1"' : 'min="0"');
  return (
    back("settings", "Store settings") +
    head("Delivery timing") +
    form(
      "timingSettings",
      hidden("unit", "days") +
        panel(
          "Delivery schedule",
          `${legacy ? '<p class="loadWarning">Your previous schedule is still active. Review these suggested days and save to switch.</p>' : ""}
    <div class="duo"><label>Update the estimate when<select name="anchor" onchange="previewTiming()">${Object.entries(
      {
        placed: "Order is placed · fixed date",
        preparing: "Preparation starts",
        ready: "Order is ready for pickup",
      },
    )
      .map(
        ([key, label]) =>
          `<option value="${key}" ${key === p.anchor ? "selected" : ""}>${label}</option>`,
      )
      .join("")}</select></label>
    ${input("close", "Deliver by · Pune time", "time", p.close, true, 'oninput="previewTiming()"')}</div>
    <p>Use whole calendar days, including weekends. Enter 0 for the same day. At or after the daily deadline, counting starts tomorrow.</p>
    <div class="etaFields">${days("queue", "Wait to start")}${days("prep", "Prepare & pack")}${days("travel", "Pickup & delivery")}</div>
    <p class="manifest" id="timingPreview" aria-live="polite"></p>
    <small>The first estimate adds all three stages. Split deliveries share one deadline. A retry uses only the pickup and delivery days.</small>`,
        ) +
        panel(
          "Delivery alerts",
          `<div class="duo">${days("warn", "Yellow before delivery")}${days("red", "Red after deadline")}</div>
    <div id="alertPreview"></div><small>Yellow starts at midnight on the warning date. Orange starts when the deadline passes. Red starts after the number of full days above.</small>`,
        ) +
        panel(
          "Apply changes",
          tickField(
            "applyOpen",
            "Also update open orders awaiting pickup",
            false,
          ) +
            "<small>By default, only new orders get new dates. Manual dates, retries and orders already picked up stay unchanged. Reports keep the original estimate. Alert colours apply across all panels.</small>",
        ),
      "Save delivery timing",
    )
  );
}
function previewTiming() {
  const f = $('form[data-action="timingSettings"]').elements;
  const preview = $("#timingPreview");
  const [q, p, r, warn, red] = ["queue", "prep", "travel", "warn", "red"].map(
    (k) => f[k].valueAsNumber,
  );
  if (
    ![f.queue, f.prep, f.travel, f.warn, f.red, f.close].every(
      (el) => el.validity.valid,
    )
  ) {
    preview.textContent =
      "Choose a deadline and whole days from 0 to 365. Red needs at least 1 day.";
    $("#alertPreview").innerHTML = "";
    return;
  }
  const now = nowSec(),
    today = istSeconds(istDay(now) + "T" + f.close.value),
    total = q + p + r;
  const due = today + 86400 * (total + Number(now >= today));
  preview.textContent =
    "Ordered now → deliver by " +
    stamp(due) +
    " IST. " +
    {
      placed: "This date stays fixed.",
      preparing:
        "When preparation starts, recalculate using " +
        pluralCount(p + r, "day") +
        ".",
      ready:
        "When ready for pickup, recalculate using " +
        pluralCount(r, "day") +
        ".",
    }[f.anchor.value];
  $("#alertPreview").innerHTML = timingLegend({ unit: "days", warn, red });
}
function changeEta() {
  const o = order();
  if (!o?.timing) return empty("Select an open order");
  return (
    back("order/" + id, "Order #" + id) +
    panel(
      "Update expected delivery",
      timingStrip(o, true) +
        form(
          "reviseTiming",
          hidden("id", id) +
            hidden("previous", o.timing.due) +
            input(
              "eta",
              "Deliver by · Pune time",
              "datetime-local",
              istIso(o.timing.due).slice(0, 16),
            ) +
            input(
              "reason",
              "Reason shown to the customer and driver",
              "text",
              "",
              true,
              'maxlength="200"',
            ) +
            "<p>This exact time overrides the automatic estimate, including the daily deadline. The original estimate remains in performance reports.</p>",
          "Update delivery time",
        ),
    )
  );
}
let reportOptions = null;
function performancePage() {
  if (!reportOptions)
    reportOptions = {
      from: istDay(nowSec() - 29 * 86400),
      to: istDay(nowSec()),
      unit: "day",

      basis: "original",
      detail: "",
    };
  const p = reportOptions;
  const pick = (key, label, options) =>
    `<label>${label}<select onchange="setReport('${key}',this.value)">${Object.entries(
      options,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${p[key] === k ? "selected" : ""}>${v}</option>`,
      )
      .join("")}</select></label>`;
  return (
    back("reports", "All reports") +
    head("Delivery performance", btn("Refresh", "refresh()", "outline")) +
    '<div class="tools">' +
    btn("Export CSV", "downloadPerformance()", "primary") +
    href("orders", "Orders", "link") +
    "</div>" +
    `<section class="panel reportOptions"><label>Ordered from<input type="date" value="${p.from}" onchange="setReport('from',this.value)"></label><label>Through<input type="date" value="${p.to}" onchange="setReport('to',this.value)"></label>
 ${pick("unit", "Group by", { day: "Day", week: "Week · Monday start", month: "Month" })}
 ${pick("basis", "Measure against", { original: "Original estimate", due: "Latest ETA" })}
 </section>
 <div class="tools reportShortcuts">${[1, 7, 30, 90].map((n) => btn(n === 1 ? "Today" : "Last " + n + " days", "rangeReport(" + n + ")", "outline")).join("")}</div>
 <div id="reportBody"></div>`
  );
}
function setReport(key, value) {
  reportOptions[key] = value;
  reportOptions.detail = "";
  renderReport();
}
function rangeReport(n) {
  reportOptions.to = istDay(nowSec());
  reportOptions.from = istDay(nowSec() - (n - 1) * 86400);
  reportOptions.detail = "";
  render();
}
function periodKey(day, unit = reportOptions.unit) {
  if (unit === "month") return day.slice(0, 7);
  if (unit === "week") {
    const d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }
  return day;
}
function statsFor(rows) {
  const completed = rows.filter((o) => o.status === "Delivered"),
    open = rows.filter((o) => o.status !== "Delivered");
  const score = (o) => timingRating(o, reportOptions.basis === "original");
  const late = completed.filter((o) => score(o).delta > 0);
  const pct = completed.length
    ? Math.round((100 * (completed.length - late.length)) / completed.length)
    : null;
  const avg = (list, metric) =>
    list.length
      ? spanTime(list.reduce((n, o) => n + score(o)[metric], 0) / list.length)
      : "—";
  return {
    done: completed.length,
    onTime: completed.length - late.length,
    late: late.length,
    pct,
    elapsed: avg(completed, "age"),
    delay: avg(late, "delta"),
    open: open.length,
    behind: open.filter((o) => score(o).delta > 0).length,
  };
}
function drillReport(key) {
  reportOptions.detail = key;
  renderReport();
  $("#reportDetail")?.scrollIntoView({ block: "start", behavior: "smooth" });
}
let performanceRows = [];
function renderReport() {
  performanceRows = [];
  const p = reportOptions,
    target = $("#reportBody");
  if (!target) return;
  if (p.from && p.to && p.from > p.to) {
    target.innerHTML = empty("Choose a start date before the end date.");
    return;
  }
  const cohort = data.orders.filter((o) => {
    const day = o.created.slice(0, 10);
    return (
      (!p.from || day >= p.from) && (!p.to || day <= p.to) && genuineOrder(o)
    );
  });
  const rows = cohort.filter(scoreable),
    groups = new Map();
  for (const o of rows) {
    const key = periodKey(o.created.slice(0, 10));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  const total = statsFor(rows);
  const cards = [
    [
      "On time",
      total.pct === null ? "—" : total.pct + "%",
      total.onTime + " of " + total.done + " delivered",
    ],
    [
      "Delivered late",
      total.late,
      total.late ? total.delay + " average delay" : "No late completions",
    ],
    ["Open & late", total.behind, total.open + " open orders"],
    ["Avg. order to door", total.elapsed, "Completed orders"],
  ];
  const body = [...groups]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, list]) => {
      const r = statsFor(list);
      const minutes = (values) =>
        values.length
          ? (values.reduce((a, b) => a + b, 0) / values.length / 60).toFixed(2)
          : "";
      const delivered = list
        .filter((o) => o.status === "Delivered")
        .map((o) => timingRating(o, p.basis === "original"));
      performanceRows.push([
        day,
        p.unit,
        p.from,
        p.to,

        p.basis === "original" ? "Original" : "Latest",
        r.done,
        r.onTime,
        r.late,
        r.pct ?? "",
        minutes(delivered.map((s) => s.age)),
        minutes(delivered.filter((s) => s.delta > 0).map((s) => s.delta)),
        r.open,
        r.behind,
      ]);
      return `<tr><td>${btn(day, `drillReport('${day}')`, "link")}</td><td>${r.done}</td><td>${r.onTime}</td><td>${r.late}</td><td>${r.pct === null ? "—" : `<div class="etaRate"><span style="width:${r.pct}%"></span></div>${r.pct}%`}</td><td>${r.elapsed}</td><td>${r.delay}</td><td>${r.open}</td><td>${r.behind}</td></tr>`;
    })
    .join("");
  const overdue = rows.filter(
    (o) =>
      o.status !== "Delivered" &&
      timingRating(o, p.basis === "original").delta > 0,
  );
  const breakdown = [
    "Placed",
    "Preparing",
    "Ready",
    "Out for delivery",
    "Delivery failed",
    "Scheduled",
  ]
    .map((k) => [k, overdue.filter((o) => o.status === k).length])
    .filter(([, count]) => count);
  const detail = p.detail ? groups.get(p.detail) : overdue;
  target.innerHTML = `<div class="reportCards">${cards.map(([k, v, l]) => `<section><small>${k}</small><strong>${v}</strong><small>${l}</small></section>`).join("")}</div>
 <section class="panel"><h2>By order date</h2>
 <p>Pune time · One result per order, measured at final delivery. On-time rate uses completed orders only. Select a period to view orders.</p>
 ${body ? `<div class="reportScroll"><table><thead><tr>${["Period", "Delivered", "On time", "Late", "On-time rate", "Avg. total", "Avg. late by", "Open", "Overdue"].map((h) => "<th>" + h + "</th>").join("")}</tr></thead><tbody>${body}</tbody></table></div>` : empty("No timed orders for this period")}
 <p> ${rows.filter((o) => o.timing.legacy).length} estimates for orders open at installation · ${cohort.length - rows.length} excluded (unconfirmed, cancelled, held or missing timing).</p></section>
 <section class="panel" id="reportDetail"><div class="row"><h2>${p.detail ? "Orders · " + p.detail : "Open overdue orders"}</h2>${p.detail ? btn("Show overdue", "drillReport('')", "outline") : ""}</div>
 ${!p.detail && breakdown.length ? '<div class="reportStage">' + breakdown.map(([k, n]) => "<span>" + k + " · <b>" + n + "</b></span>").join("") + "</div>" : ""}
 <p>Order cards show the current ETA and any original deadline.</p>${orderRows(detail || [])}</section>`;
}

function downloadPerformance() {
  if (!performanceRows.length)
    return message("No timed orders to export for this period.", true);
  const rows = [
    [
      "Period start (IST)",
      "Grouped by",
      "From",
      "Through",

      "Deadline",
      "Delivered",
      "On time",
      "Late",
      "On-time %",
      "Average order to delivery (min)",
      "Average delay of late deliveries (min)",
      "Open",
      "Open late",
    ],
    ...performanceRows,
  ];
  const file = new Blob(
    ["\uFEFF" + rows.map((row) => row.join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download =
    "delivery-" + reportOptions.unit + "-" + istDay(nowSec()) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
