const puneToday = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
let sheetDate = puneToday(),
  sheetStage = "open",
  routeGroup = "both",
  routeSearch = "";
function production() {
  return (
    head(
      "Daily production",
      btn(icon("sheet") + "Print sheet", "window.print()"),
    ) +
    `<div class="tools noPrint"><label>Order date<input type="date" value="${sheetDate}" onchange="sheetDate=this.value;render()"></label>
 ${btn("Today", "sheetDate=puneToday();render()", "outline")}${btn("All dates", "sheetDate='';render()", "outline")}
 <select aria-label="Production stage" onchange="sheetStage=this.value;render()">${Object.entries(
   {
     open: "Still to prepare",
     Placed: "Not started",
     Preparing: "In preparation",
     Ready: "Packed",
     all: "All accepted items",
   },
 )
   .map(
     ([v, k]) =>
       `<option value="${v}" ${sheetStage === v ? "selected" : ""}>${k}</option>`,
   )
   .join("")}</select>
 ${btn("Refresh", "refresh()", "outline")}</div>` +
    sheetBody()
  );
}
function sheetBody() {
  const groups = new Map(),
    orders = new Set();
  let demo = 0,
    qty = 0,
    flour = 0;
  for (const o of data.orders) {
    if (sheetDate && !o.created.startsWith(sheetDate)) continue;
    if (
      !live(o) &&
      !["Delivered", "Scheduled", "Delivery failed"].includes(o.status) &&
      !(o.status === "Cancelled" && o.run_no)
    )
      continue;
    for (const p of orderLines(o)) {
      if (
        p.stage === "Cancelled" ||
        !(
          sheetStage === "all" ||
          (sheetStage === "open" &&
            ["Placed", "Preparing"].includes(p.stage)) ||
          sheetStage === p.stage
        )
      )
        continue;
      const key = p.category + " · " + p.name;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...p, order: o.id });
      if (/flour|atta|पीठ/i.test(p.category + " " + p.name))
        flour += packGrams(p) || 0;
      if (o.demo && !orders.has(o.id)) demo++;
      orders.add(o.id);
      qty += p.qty;
    }
  }
  const label = {
    open: "Still to prepare",
    Placed: "Not started",
    Preparing: "In preparation",
    Ready: "Packed",
    all: "All accepted items",
  }[sheetStage];
  return `<section id="printSheet" class="panel"><small>${esc(shopName())} · Orders from ${sheetDate || "all dates"} · ${label}</small>
 <h2>${orders.size} ${orders.size === 1 ? "order" : "orders"} · ${qty} packs · ${Number((flour / 1000).toFixed(3))} kg flour</h2>
 <p>Flour totals include flour or atta labelled items with g or kg packs.${demo ? " Includes " + demo + (demo === 1 ? " demo order." : " demo orders.") : ""}</p>
 ${
   [...groups]
     .sort(([a], [b]) => a.localeCompare(b))
     .map(
       ([
         name,
         rows,
       ]) => `<section class="sheetGroup"><div class="row"><b>${esc(name)}</b><b>${packs(rows)} packs${batchWeight(rows)}</b></div>
 ${[...new Set(rows.map((p) => p.pack))]
   .map((size) => {
     const list = rows.filter((p) => p.pack === size);
     return `<div class="packLine"><span>□ &nbsp;${packs(list)} × ${esc(size)}</span><small>${list.map((p) => "#" + p.order + " (" + p.qty + ")").join(", ")}</small></div>`;
   })
   .join("")}</section>`,
     )
     .join("") || empty("No matching items")
 }
 <p>Prepared by __________________ &nbsp; Checked by __________________</p></section>`;
}
function packGrams(p) {
  const m = p.pack.match(/^([0-9]+(?:\.[0-9]+)?)\s*(kg|g)$/i);
  return m
    ? Number(m[1]) * (m[2].toLowerCase() === "kg" ? 1000 : 1) * p.qty
    : null;
}
function routes() {
  return (
    head(
      owner ? "Assign by area" : "Pickup by area",
      btn("Refresh", "refresh()", "outline"),
    ) +
    back("dispatch", owner ? "Dispatch" : "My deliveries") +
    `<div class="tools"><select aria-label="Group stops by" onchange="routeGroup=this.value;drawStops()"><option value="both">Area and PIN</option><option value="area" ${routeGroup === "area" ? "selected" : ""}>Area only</option><option value="pin" ${routeGroup === "pin" ? "selected" : ""}>PIN only</option></select>
 <input type="search" value="${esc(routeSearch)}" placeholder="Search routes" oninput="routeSearch=this.value;drawStops()"></div><div id="stops">${stopList()}</div>`
  );
}
function drawStops() {
  $("#stops").innerHTML = stopList();
}
function stopList() {
  const groups = new Map();
  for (const o of data.orders.filter((o) => o.status === "Ready")) {
    const d = o.destination || {},
      area = d.area?.trim() || "Area missing",
      pin = d.pin || o.address?.match(/\b[1-9]\d{5}\b/)?.[0] || "PIN missing";
    const label =
      routeGroup === "both"
        ? area + " · " + pin
        : routeGroup === "pin"
          ? pin
          : area;
    if (
      ![label, o.recipient, o.driver || "Unassigned", o.address, "#" + o.id]
        .join(" ")
        .toLowerCase()
        .includes(routeSearch.trim().toLowerCase())
    )
      continue;
    const key = label.toLowerCase();
    if (!groups.has(key)) groups.set(key, { label, list: [] });
    groups.get(key).list.push(o);
  }
  return (
    [...groups]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        (
          [, g],
          i,
        ) => `<section class="panel routeGroup"><div class="row"><h2>${icon("pin")}${esc(g.label)}</h2>${badge(g.list.length + (g.list.length === 1 ? " order" : " orders"))}</div>
 <p>${pluralCount(packCount(g.list), "pack")} · ${g.list.filter(partial).length} partial · ${money(g.list.filter((o) => !o.paid && !o.demo).reduce((n, o) => n + tripTotal(o), 0))} to collect</p>
 ${
   owner
     ? `<div class="tools"><label>Assign to<select aria-label="Driver for group"><option value="">Select driver</option>${driverOptions()}</select></label>${btn("Assign selected orders", "assignStops(this)")}</div>`
     : ""
 }
 ${g.list.map((o) => `<div class="line">${owner ? `<input type="checkbox" aria-label="Assign order ${o.id}" value="${o.id}" ${o.rider ? "" : "checked"}>` : ""}<div>${href("order/" + o.id, "#" + o.id + " · " + esc(o.recipient) + (o.demo ? " · Demo" : ""), "link")}<small>${esc(o.address)}</small><small>${readiness(o)} · ${esc(o.driver || "Unassigned")}</small>${timingStrip(o)}<div class="manifest">${labelItems(loadItems(o))}</div></div>${driver ? btn("Pick up", "pickup(" + o.id + ",this)") : badge(orderStatus(o))}</div>`).join("")}</section>`,
      )
      .join("") || empty("No ready orders in this group")
  );
}
async function assignStops(button) {
  const el = button.closest(".routeGroup"),
    rider = el.querySelector("select").value,
    updates = {};
  el.querySelectorAll("input:checked").forEach((c) => (updates[c.value] = []));
  if (!rider || !Object.keys(updates).length)
    return message("Choose a driver and at least one order.", true);
  button.disabled = true;
  try {
    await api("kitchen", {
      step: "assign",
      rider,
      updates: JSON.stringify(updates),
    });
    await refresh("routes", "Route assigned");
  } finally {
    button.disabled = false;
  }
}
