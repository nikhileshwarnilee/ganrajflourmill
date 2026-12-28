const pickupLines = (o) => orderLines(o).filter((p) => p.stage === "Ready");
const extraPickup = (o) =>
  o.status === "Out for delivery" && !o.door_at && o.work.includes("Ready");
const pickupOrders = () =>
  data.orders.filter((o) => o.status === "Ready" || extraPickup(o));
const pickupPacks = (list) =>
  list.reduce((n, o) => n + packs(pickupLines(o)), 0);
function extraNotice(o) {
  if (!extraPickup(o)) return "";
  const qty = packs(pickupLines(o));
  return `<div class="extraPickup"><strong>${icon("box")} ${pluralCount(qty, "more pack")} ready at shop</strong><small>${labelItems(pickupLines(o))}</small>${driver ? href("load", "Open shop pickup " + icon("arrow"), "link") : "<small>Reserved for " + esc(o.driver) + " on this trip</small>"}</div>`;
}

const onRoad = () => data.orders.filter((o) => o.status === "Out for delivery");
const packCount = (list) => list.reduce((n, o) => n + packs(loadItems(o)), 0);
const pluralCount = (n, noun) => n + " " + noun + (n === 1 ? "" : "s");
const stopPlace = (o) => {
  const d = o.destination || {};
  return {
    area: [d.area, d.pin].filter(Boolean).join(" · ") || "Other addresses",
    building: d.building || d.street || o.address || "Order #" + o.id,
    flat: d.flat || "",
    street: d.street || "",
  };
};
function loadNav() {
  const ready = pickupOrders(),
    out = onRoad();
  return `<div class="loadNav">${href("load", icon("box") + "<span>Shop pickup<small>" + pluralCount(pickupPacks(ready), "pack") + " · " + pluralCount(ready.length, "order") + "</small></span>", "loadAction")}
 ${href("round", icon("truck") + "<span>My route<small>" + pluralCount(packCount(out), "pack") + " · " + pluralCount(out.length, "order") + "</small></span>", "loadAction")}</div>`;
}
function combinePacks(list, linesFor = loadItems) {
  const groups = new Map();
  for (const o of list)
    for (const p of linesFor(o)) {
      const key = JSON.stringify([p.id, p.name, p.pack, !!o.demo]);
      if (!groups.has(key))
        groups.set(key, {
          name: p.name,
          pack: p.pack,
          demo: o.demo,
          qty: 0,
          lines: [],
        });
      const row = groups.get(key);
      row.qty += Number(p.qty);
      row.lines.push({
        id: o.id,
        i: p.i,
        run: o.run_no,
        version: o.case_version,
        qty: p.qty,
      });
    }
  return [...groups.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.pack.localeCompare(b.pack),
  );
}
const packTitle = (p) =>
  `<b>${esc(p.name)}</b> · ${esc(p.pack)}${p.demo ? " · Demo" : ""}`;
function vehicleList(list, showOrders = true) {
  return (
    combinePacks(list)
      .map(
        (p) =>
          `<div class="vehicleItem"><strong>${p.qty} ×</strong><div>${packTitle(showOrders ? p : { ...p, demo: false })}${showOrders ? `<small>${p.lines.map((l) => "#" + l.id + " × " + l.qty).join(" · ")}</small>` : ""}</div></div>`,
      )
      .join("") || "<p>No packs left to take from the vehicle.</p>"
  );
}
// Only order IDs, line indexes, quantities and versions are held in the current tab.
let draftCache = {};
function loadKey() {
  return "sample-shop-load-" + user.id + "-" + istDay(nowSec());
}
function readDraft() {
  const key = loadKey();
  if (!draftCache[key]) {
    try {
      draftCache[key] = JSON.parse(sessionStorage.getItem(key));
    } catch {}
    draftCache[key] ??= { omit: [], marks: [] };
  }
  return draftCache[key];
}
function saveDraft(draft) {
  draftCache[loadKey()] = draft;
  try {
    sessionStorage.setItem(loadKey(), JSON.stringify(draft));
  } catch {}
}
const ticket = (o) => [o.id, o.run_no, o.case_version].join("/");
const markKey = (row) => JSON.stringify(row.lines);
function loadPlan() {
  const all = pickupOrders(),
    draft = readDraft();
  const chosen = all.filter((o) => !draft.omit.includes(ticket(o)));
  const rows = combinePacks(chosen, pickupLines),
    keys = rows.map(markKey);
  const marked = rows.filter((r, i) => draft.marks.includes(keys[i]));
  return { all, draft, chosen, rows, keys, marked };
}
function loadPage() {
  if (!driver) return empty("Driver sign-in required");
  return (
    back("dispatch", "My deliveries") +
    head("Shop pickup", btn("Refresh", "refresh()", "outline")) +
    href("routes", icon("pin") + "Pickup by area", "outline") +
    '<div id="pickupPlan">' +
    pickupPlan() +
    "</div>"
  );
}
function pickupPlan() {
  const { all, draft, chosen, rows, keys, marked } = loadPlan();
  if (!all.length)
    return empty(
      "No orders ready for pickup",
      href("round", "View my route", "primary"),
    );
  const prior = all.filter((o) => o.created.slice(0, 10) !== istDay(nowSec()));
  const areas = [...new Set(all.map((o) => stopPlace(o).area))];
  const extras = chosen.filter(extraPickup);
  const done = packs(marked),
    total = packs(rows);
  return `<section class="loadMeter"><small>TODAY’S PICKUP · ${pluralCount(all.length, "order")} · ${pluralCount(pickupPacks(all), "pack")}</small>
 <h2>${done} of ${pluralCount(total, "pack")} checked</h2>
 <progress value="${done}" max="${total || 1}"></progress>
 <p>${pluralCount(rows.length, "pack size")} for ${pluralCount(chosen.length, "order")} · ready now${prior.length ? " (includes " + pickupPacks(prior) + " packs from earlier orders)" : ""}</p></section>
 ${extras.length ? `<div class="extraPickup"><strong>${icon("truck")} Add to current deliveries</strong>${extras.map((o) => `<div><b>#${o.id} · ${esc(o.recipient)}${o.demo ? " · Demo" : ""}</b><small>${pluralCount(packCount([o]), "pack")} already in vehicle · pick up ${pluralCount(pickupPacks([o]), "more pack")}</small></div>`).join("")}<small>Only check the extra packs below. The driver, delivery fee and OTP stay the same.</small></div>` : ""}
 <details class="panel loadChoices"><summary>Choose orders · ${chosen.length} of ${all.length}</summary>
 <div class="tools">${btn("All orders", "chooseOrders(true)", "outline")}${btn("Clear", "chooseOrders(false)", "outline")}</div>
 ${areas.length > 1 ? `<label>Load one area<select onchange="if(this.value)chooseArea(this.value)"><option value="">Select area</option>${areas.map((name) => `<option>${esc(name)}</option>`).join("")}</select></label>` : ""}
 ${all.map((o) => `<label class="chooseLoad"><input type="checkbox" ${chosen.includes(o) ? "checked" : ""} onchange="chooseOrders(this.checked,${o.id})"><span>#${o.id} · ${esc(o.recipient)}${o.demo ? " · Demo" : ""}<small>${esc(stopPlace(o).area)} · ${esc(stopPlace(o).building)}</small><small>${labelItems(pickupLines(o))}</small></span>${badge(extraPickup(o) ? "Add to trip" : partial(o) ? "Partial" : "Full")}</label>`).join("")}</details>
 <p>Check the quantities you are collecting now. Confirm only after loading them.</p>
 ${draft.marks.some((k) => !keys.includes(k)) ? '<p class="loadWarning">The selection has changed. Recheck affected quantities before departure.</p>' : ""}
 <div class="loadRows">${rows.map((p, i) => `<label class="loadItem ${marked.includes(p) ? "picked" : ""}"><input type="checkbox" data-pack="${i}" onchange="markPack(${i},this.checked)" ${marked.includes(p) ? "checked" : ""}><span>${packTitle(p)}<small>${p.lines.map((l) => "#" + l.id + " × " + l.qty).join(" · ")}</small></span><strong>× ${p.qty}</strong></label>`).join("")}</div>
 <div class="startLoad"><button type="button" class="primary" onclick="confirmLoad(this)" ${!total || done !== total ? "disabled" : ""}>${total === done && total ? (extras.length ? "Confirm pickup & update route" : "Confirm pickup & start route") : total ? "Check " + pluralCount(total - done, "more pack") : "Choose orders to load"}</button>${href("round", "In vehicle · " + packCount(onRoad().filter((o) => !o.door_at)), "link")}</div>`;
}
function chooseArea(name) {
  const { all, draft } = loadPlan();
  draft.omit = all.filter((o) => stopPlace(o).area !== name).map(ticket);
  redrawChoices(draft);
}
function chooseOrders(enabled, key) {
  const { all, draft } = loadPlan();
  const chosen = all.filter((o) => (key ? o.id === key : true)).map(ticket);
  draft.omit = all
    .map(ticket)
    .filter((k) => (chosen.includes(k) ? !enabled : draft.omit.includes(k)));
  redrawChoices(draft);
}
function redrawChoices(draft) {
  saveDraft(draft);
  const y = window.scrollY;
  $("#pickupPlan").innerHTML = pickupPlan();
  $(".loadChoices").open = true;
  window.scrollTo(0, y);
}
function markPack(i, checked) {
  const { draft, keys } = loadPlan();
  draft.marks = keys.filter((k, n) =>
    n === i ? checked : draft.marks.includes(k),
  );
  saveDraft(draft);
  const y = window.scrollY;
  $("#pickupPlan").innerHTML = pickupPlan();
  document
    .querySelector('[data-pack="' + i + '"]')
    ?.focus({ preventScroll: true });
  window.scrollTo(0, y);
}
async function confirmLoad(button) {
  const { chosen, rows, marked } = loadPlan();
  if (!rows.length || marked.length !== rows.length) return;
  const orders = Object.fromEntries(
    chosen.map((o) => [
      o.id,
      {
        append: extraPickup(o),
        run: o.run_no,
        version: o.case_version,
        lines: pickupLines(o).map((p) => [p.i, Number(p.id), Number(p.qty)]),
      },
    ]),
  );
  button.disabled = true;
  try {
    await api("pickupLoad", { orders: JSON.stringify(orders) });
    saveDraft({ omit: [], marks: [] });
    roundSearch = "";
    expandedStop = [];
    await refresh(
      "round",
      pluralCount(pickupPacks(chosen), "pack") +
        " picked up for " +
        pluralCount(chosen.length, "order"),
    );
  } catch (err) {
    button.disabled = false;
    message(err.message, true);
  }
}
let roundSearch = "",
  expandedStop = [],
  roundDriver = "";
function stopGroups(list) {
  const groups = new Map();
  const normal = (v) => v.trim().replace(/\s+/g, " ").toLowerCase();
  for (const o of [...list].sort(
    (a, b) =>
      (a.timing?.due || Infinity) - (b.timing?.due || Infinity) || a.id - b.id,
  )) {
    const place = stopPlace(o);
    const key = JSON.stringify([
      o.rider,
      normal(place.area),
      normal(place.building),
      !!o.demo,
    ]);
    if (!groups.has(key))
      groups.set(key, { ...place, list: [], driver: o.driver });
    groups.get(key).list.push(o);
  }
  // Keep neighbouring stops together. The earliest delivery deadline sets each area's priority.
  const areas = new Map();
  for (const group of groups.values()) {
    const key = normal(group.area);
    if (!areas.has(key)) areas.set(key, []);
    areas.get(key).push(group);
  }
  return [...areas.values()].flat().map((g, i) => ({ ...g, number: i + 1 }));
}
function roundPage() {
  const list = onRoad();
  if (owner && !list.some((o) => o.rider == roundDriver)) roundDriver = "";
  return (
    back("dispatch", owner ? "Dispatch" : "My deliveries") +
    head(
      owner ? "Driver routes" : "My route",
      btn("Refresh", "refresh()", "outline"),
    ) +
    (owner
      ? `<label>Delivery person<select onchange="roundDriver=this.value;drawRound()"><option value="">All active routes</option>${data.riders
          .filter((r) => list.some((o) => o.rider === r.id))
          .map(
            (r) =>
              `<option value="${r.id}" ${roundDriver == r.id ? "selected" : ""}>${esc(r.name)}</option>`,
          )
          .join("")}</select></label>`
      : "") +
    `<div class="tools roundSearch"><input type="search" value="${esc(roundSearch)}" placeholder="Area, building, customer or order #" aria-label="Find a stop" oninput="roundSearch=this.value;drawRound()">${driver ? href("load", "Shop pickup", "outline") : ""}</div><div id="roundStops">${roundBody()}</div>`
  );
}
function drawRound() {
  $("#roundStops").innerHTML = roundBody();
}
function roundBody() {
  const all = onRoad().filter(
    (o) => !owner || !roundDriver || o.rider == roundDriver,
  );
  if (!all.length)
    return empty(
      "No orders on the road",
      driver ? href("load", "Pick up ready orders", "primary") : "",
    );
  const groups = stopGroups(all);
  const vehicle = all.filter((o) => !o.door_at),
    door = all.filter((o) => o.door_at);
  const search = roundSearch.trim().toLowerCase();
  const matching = groups.filter((g) =>
    g.list.some((o) =>
      [
        g.area,
        g.building,
        o.address,
        o.recipient,
        "#" + o.id,
        o.phone,
        o.driver,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search),
    ),
  );
  const areas = new Map();
  matching.forEach((g, i) => {
    const key = g.area.trim().replace(/\s+/g, " ").toLowerCase();
    if (!areas.has(key)) areas.set(key, { name: g.area, stops: [] });
    areas.get(key).stops.push({ g, i });
  });
  const due = money(
    all.filter((o) => !o.demo && !o.paid).reduce((n, o) => n + tripTotal(o), 0),
  );
  return `<section class="routeStats">${[
    ["pin", groups.length, "Stops"],
    ["truck", packCount(vehicle), "Packs in vehicle"],
    ["door", packCount(door), "Packs at door"],
    ["wallet", due, "To collect"],
  ]
    .map(
      ([symbol, value, title]) =>
        `<div>${icon(symbol)}<span><small>${title}</small><strong>${value}</strong></span></div>`,
    )
    .join("")}</section>
  <details class="panel inventory"><summary>View all items in vehicle (${packCount(vehicle)})</summary>${vehicleList(vehicle)}</details>
  ${search ? `<small>Showing ${matching.length} of ${groups.length} stops · Totals cover the full route</small>` : ""}
  ${matching.length > 1 ? `<div class="stopJump" aria-label="Jump to a stop">${matching.map((g, i) => btn(g.number + " · " + esc(g.area.split(" · ")[0]) + " / " + esc(g.building), "jumpStop(" + i + ")", "outline")).join("")}</div>` : ""}
  ${
    [...areas.values()]
      .map(
        ({ name, stops }) => `<section class="routeArea">
   <div class="areaBand">${icon("pin")}<h2><small>Delivery area</small>${esc(name)}</h2><span>${pluralCount(stops.length, "stop")} · ${pluralCount(
     stops.reduce((n, x) => n + x.g.list.length, 0),
     "order",
   )}</span></div>
   ${stops.map(({ g, i }) => stopCard(g, i, matching.length)).join("")}</section>`,
      )
      .join("") || empty("No matching stops")
  }`;
}
function jumpStop(i) {
  const el = document.querySelectorAll(".stopCard")[i];
  if (!el) return;
  el.open = true;
  expandedStop = el.dataset.stops.split(",").map(Number);
  const area = el.closest(".routeArea");
  (area.querySelector(".stopCard") === el ? area : el).scrollIntoView({
    block: "start",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}
async function afterDoor(key) {
  roundSearch = "";
  await refresh("round", "Delivery confirmed for #" + key);
  const stops = [...document.querySelectorAll(".stopCard")];
  const same = stops.findIndex((el) =>
    el.dataset.stops.split(",").some((s) => expandedStop.includes(Number(s))),
  );
  if (stops.length) {
    const i = same < 0 ? 0 : same;
    const note = document.createElement("p");
    note.className = "success";
    note.textContent =
      "Delivered #" +
      key +
      " · " +
      (same < 0 ? "Next stop" : "Continue at this stop");
    stops[i].querySelector("summary").after(note);
    jumpStop(i);
  }
}
function stopCard(g, i, count) {
  const ids = g.list.map((o) => o.id);
  const open =
    count === 1 || i === 0 || expandedStop.some((k) => ids.includes(k));
  const fromVehicle = g.list.filter((o) => !o.door_at);
  return `<details class="panel stopCard" ${open ? "open" : ""} data-stops="${ids.join(",")}">
  <summary><span class="stopNumber">${icon("building")}</span><span class="stopTitle"><small>Stop ${g.number}${owner ? " · Driver: " + esc(g.driver || "Unassigned") : ""}</small><b>${esc(g.building)}</b></span>
  <span class="stopMeta">${pluralCount(ids.length, "order")} · ${pluralCount(packCount(fromVehicle), "pack")} in vehicle${g.list[0].timing?.due ? "<small>Due by " + stamp(g.list[0].timing.due) + "</small>" : ""}</span>${icon("down")}</summary>
  <div class="stopBody">${fromVehicle.length > 1 ? `<div class="stopLoad"><strong>${icon("truck")} Take from vehicle · all ${fromVehicle.length} orders</strong>${vehicleList(fromVehicle)}</div>` : ""}
  ${g.list.map((o) => stopOrder(o, fromVehicle.length > 1)).join("")}</div></details>`;
}
function stopOrder(o, combined) {
  const place = stopPlace(o);
  const title = o.door_at
    ? "Hand over"
    : combined
      ? "Customer’s items"
      : "Take from vehicle";
  return `<section class="doorOrder">
   <div class="customerHead">${icon("user")}<div><small>Customer · #${o.id}${o.demo ? " · Demo" : ""}</small>${href("order/" + o.id, esc(o.recipient) + icon("arrow"), "link")}</div>${badge(o.door_at ? "At doorstep" : "In vehicle")}</div>
   <div class="doorContent"><div><h3>${icon("door")} ${place.flat ? "Flat / house " + esc(place.flat) : "Delivery address"}</h3><p>${esc(o.address)}</p>
   ${o.destination?.instructions ? `<p class="doorNote">${esc(o.destination.instructions)}</p>` : ""}
   ${timingStrip(o)}${extraNotice(o)}</div>
   <div class="customerItems"><strong>${icon(o.door_at || combined ? "box" : "truck")} ${title} · ${pluralCount(packCount([o]), "pack")}</strong>${vehicleList([o], false)}</div></div>
   <div class="doorFoot"><strong>${icon("wallet")} ${o.paid ? "Paid · Nothing to collect" : (o.demo ? "Demo · " : "Collect ") + money(tripTotal(o))}</strong>
   ${
     driver
       ? `<div class="doorButtons">${o.demo ? "" : `<a class="outline" href="tel:${esc(o.phone)}">${icon("phone")} Call</a>`}
   ${o.door_at ? btn("Return to vehicle", "moveAtDoor(" + o.id + ",0,this)", "outline") : ""}
   ${o.door_at ? href("action/" + o.id + "/door", icon("check") + "Confirm delivery", "primary") : btn(icon("door") + "Take to door", "moveAtDoor(" + o.id + ",1,this)")}</div>`
       : ""
   }</div></section>`;
}
async function moveAtDoor(key, take, button) {
  const o = data.orders.find((o) => o.id === key);
  expandedStop = button
    .closest(".stopCard")
    .dataset.stops.split(",")
    .map(Number);
  button.disabled = true;
  try {
    await api("moveAtStop", {
      id: key,
      take,
      version: o.case_version,
      run: o.run_no,
    });
    await refresh(
      take ? "action/" + key + "/door" : "round",
      take ? "" : "Returned to vehicle",
    );
  } catch (err) {
    button.disabled = false;
    message(err.message, true);
  }
}
