let kitchenStage = "Placed",
  kitchenQuery = "",
  kitchenDay = "",
  kitchenRider = null;
const prepSteps = {
  Placed: "To prepare",
  Preparing: "In preparation",
  Ready: "Packed",
};
function kitchen() {
  kitchenRider = null;
  return (
    head("Prepare by product", btn("Refresh", "refresh()", "outline")) +
    `<div class="ops kitchenIntro"><div><span>${icon("box")} Product batches</span><h2>${dispatchOptions[data.collection.dispatch]}</h2><p>Each pack size stays together. Select individual orders or an entire batch.</p></div>${href("dispatch", "Dispatch " + icon("arrow"), "outline")}</div>
 <div class="tools kitchenFilter"><input type="search" placeholder="Product, area, name or order #" aria-label="Search batches" value="${esc(kitchenQuery)}" oninput="kitchenQuery=this.value;drawKitchen()"><input type="date" aria-label="Order date" value="${kitchenDay}" onchange="kitchenDay=this.value;drawKitchen()">${btn("Today", "kitchenDay=new Date(Date.now()+19800000).toISOString().slice(0,10);render()", "outline")}${btn("All dates", "kitchenDay='';render()", "outline")}</div>
 <div id="batches">${batchList()}</div>`
  );
}
function driverPick() {
  return `<select aria-label="Assign driver" id="batchDriver" onchange="kitchenRider=this.value"><option value="">Assign later</option>${driverOptions(kitchenRider)}</select>`;
}
function drawKitchen() {
  $("#batches").innerHTML = batchList();
}
function packedReason(o) {
  if (o.status === "Ready") return "";
  if (o.status === "Out for delivery")
    return o.door_at
      ? "At the doorstep. Return items to the vehicle in My route before adding more."
      : "Already assigned. The same driver can collect these packs in Shop pickup and deliver everything together.";
  if (data.collection.dispatch === "both" && !o.split_ok)
    return "Finish packing the order or open it to allow partial delivery.";
  return "Finish packing the remaining items. This order ships together.";
}
function batchList() {
  let rows = [];
  for (const o of data.orders.filter(live)) {
    if (kitchenDay && !o.created.startsWith(kitchenDay)) continue;
    for (const p of orderLines(o)) {
      if (
        ![p.name, p.pack, o.recipient, o.address, "#" + o.id]
          .join(" ")
          .toLowerCase()
          .includes(kitchenQuery.trim().toLowerCase())
      )
        continue;
      rows.push({ ...p, o });
    }
  }
  const tabs = Object.entries(prepSteps)
    .map(([k, l]) =>
      btn(
        l + " · " + packs(rows.filter((p) => p.stage === k)),
        `kitchenStage='${k}';kitchenRider=null;drawKitchen()`,
        k === kitchenStage ? "primary" : "outline",
      ),
    )
    .join("");
  const groups = new Map();
  for (const p of rows.filter((p) => p.stage === kitchenStage)) {
    if (!groups.has(p.name)) groups.set(p.name, []);
    groups.get(p.name).push(p);
  }
  const ready = kitchenStage === "Ready";
  const available = (p) => !ready || p.o.status === "Ready";
  const packed = rows.filter((p) => p.stage === "Ready");
  const selectable = packs(packed.filter(available));
  const extra = packs(packed.filter((p) => extraPickup(p.o)));
  const held = packs(packed) - selectable - extra;
  const disabled = ready && !selectable ? "disabled" : "";
  const packedSummary = ready
    ? `<div class="packedSummary"><b>${pluralCount(selectable, "pack")} available to assign</b>${extra ? badge(pluralCount(extra, "pack") + " for current drivers") : ""}${held ? `<span>${icon("clock")} ${pluralCount(held, "pack")} waiting</span>` : ""}${btn(icon("refresh") + "Refresh", "refresh()", "outline")}</div>`
    : "";
  return (
    `<div class="tools batchTabs">${tabs}</div>` +
    (groups.size
      ? `${packedSummary}<div class="batchActions"><label><input ${disabled} type="checkbox" onchange="selectBatch(this,'#batches')"> Select available items</label>${disabled ? "" : driverPick()}${data.collection.dispatch === "both" && !ready ? '<label><input id="batchSplit" type="checkbox"> Allow partial delivery</label>' : ""}${disabled ? "" : btn(ready ? "Assign ready orders" : kitchenStage === "Placed" ? "Start preparing" : "Mark ready", "submitBatch(this)")}<small id="selectedCount">0 packs selected</small></div>
 ${ready ? (disabled ? "<p>No new driver assignment needed here. Check the pickup notes below.</p>" : "<p>Assigning a driver applies to the whole ready order and replaces any previous driver.</p>") : "<p>Only orders without a driver will be assigned. Partial pickup applies to the whole order.</p>"}
 ${[...groups]
   .sort((a, b) => packs(b[1]) - packs(a[1]))
   .map(([name, list]) => {
     const sizes = [...new Set(list.map((p) => p.pack))];
     return `<section class="panel batch"><div class="row"><label><input type="checkbox" ${list.some(available) ? "" : "disabled"} onchange="selectBatch(this,'.batch')"> ${icon("box")} ${esc(name)}</label>${badge(packs(list) + " packs" + batchWeight(list))}</div>
 <small>${new Set(list.map((p) => p.o.id)).size} orders · ${sizes.map((size) => packs(list.filter((p) => p.pack === size)) + " × " + esc(size)).join(" · ")}</small>
 ${sizes
   .map(
     (size) =>
       `<details open><summary><label><input type="checkbox" ${list.some((p) => p.pack === size && available(p)) ? "" : "disabled"} onchange="selectBatch(this,'details')"> ${esc(size)}</label></summary>${list
         .filter((p) => p.pack === size)
         .map(
           ({ qty, o, i }) =>
             `<div class="line"><label><input class="batchItem" type="checkbox" data-key="${o.id}" data-line="${i}" data-qty="${qty}" onchange="countBatch()" ${ready && o.status !== "Ready" ? "disabled" : ""}> ${qty} ×</label><div>${href("order/" + o.id, "#" + o.id + " · " + esc(o.recipient) + (o.demo ? " · Demo" : ""), "link")}<small>${esc(o.destination?.area || "")} · ${date(o)} · ${esc(o.driver || "Unassigned")}</small><small>${readiness(o)}</small>${ready && packedReason(o) ? `<small class="packedReason">${icon(extraPickup(o) ? "truck" : "clock")}${packedReason(o)}</small>` : ""}${timingStrip(o)}</div>${badge(orderStatus(o))}</div>`,
         )
         .join("")}</details>`,
   )
   .join("")}</section>`;
   })
   .join("")}`
      : empty("No matching packs in this stage"))
  );
}
function checkedBatch() {
  return [...document.querySelectorAll(".batchItem:checked:not(:disabled)")];
}
function countBatch() {
  const rows = checkedBatch();
  const qty = rows.reduce((n, r) => n + Number(r.dataset.qty), 0);
  const orders = new Set(rows.map((r) => r.dataset.key)).size;
  $("#selectedCount").textContent =
    qty +
    " pack" +
    (qty === 1 ? "" : "s") +
    " · " +
    orders +
    " order" +
    (orders === 1 ? "" : "s") +
    " selected";
  for (const box of document.querySelectorAll(
    "#batches input[type=checkbox]:not(.batchItem):not(#batchSplit)",
  )) {
    const children = [
      ...box
        .closest("details,.batch,#batches")
        .querySelectorAll(".batchItem:not(:disabled)"),
    ];
    box.checked = !!children.length && children.every((c) => c.checked);
    box.indeterminate = !box.checked && children.some((c) => c.checked);
  }
}
function selectBatch(box, parent) {
  box
    .closest(parent)
    .querySelectorAll(".batchItem:not(:disabled)")
    .forEach((c) => (c.checked = box.checked));
  countBatch();
}
async function submitBatch(button) {
  const updates = {};
  for (const el of checkedBatch())
    (updates[el.dataset.key] ??= []).push(Number(el.dataset.line));
  if (!Object.keys(updates).length) return message("Select items first.", true);
  const step = { Placed: "Preparing", Preparing: "Ready", Ready: "assign" }[
    kitchenStage
  ];
  if (step === "assign" && !$("#batchDriver").value)
    return message("Choose a driver.", true);
  button.disabled = true;
  try {
    await api("kitchen", {
      step,
      updates: JSON.stringify(updates),
      rider: $("#batchDriver").value,
      allow: $("#batchSplit")?.checked ? 1 : 0,
    });
    if (step !== "assign") kitchenStage = step;
    await refresh("kitchen", Object.keys(updates).length + " orders updated");
    if (step === "Preparing" && $("#selectedCount")) {
      for (const row of document.querySelectorAll(".batchItem"))
        row.checked = !!updates[row.dataset.key]?.includes(
          Number(row.dataset.line),
        );
      countBatch();
    }
  } finally {
    button.disabled = false;
  }
}
async function oneLine(i, step) {
  await api("kitchen", { step, updates: JSON.stringify({ [id]: [i] }) });
  await refresh();
}
async function orderPolicy(key, allow) {
  await api("kitchen", {
    step: "policy",
    allow,
    updates: JSON.stringify({ [key]: [] }),
  });
  await refresh();
}

function batchWeight(list) {
  let grams = 0;
  for (const p of list) {
    const weight = packGrams(p);
    if (weight === null) return "";
    grams += weight;
  }
  return (
    " · " +
    (grams >= 1000
      ? (grams / 1000).toLocaleString("en-IN") + " kg"
      : grams + " g")
  );
}
