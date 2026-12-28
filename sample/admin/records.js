function customers() {
  return (
    head("Customers") +
    '<div class="tools"><input type="search" id="people" oninput="filterPeople()" placeholder="Name, phone, email or address"><select aria-label="Customer status" id="customerState" onchange="filterPeople()"><option>All</option><option>Active</option><option>Blocked</option></select></div><div class="panel" id="peopleList">' +
    peopleRows() +
    "</div>"
  );
}
function peopleRows(q = "", state = "All") {
  const spent = new Map();
  for (const trip of reportTrips(data.orders.filter(genuineOrder))) {
    const key = trip.order.customer;
    spent.set(key, (spent.get(key) || 0) + trip.total);
  }
  return (
    data.customers
      .map((c) => {
        const list = data.orders.filter((o) => o.customer === c.id),
          last = list[0];
        if (state !== "All" && state !== (c.active ? "Active" : "Blocked"))
          return "";
        if (
          ![
            c.name,
            c.email,
            ...list.flatMap((o) => [o.recipient, o.address, o.phone]),
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)
        )
          return "";
        return `<div class="line"><div><b>${esc(c.name)}</b> ${badge(c.active ? "Active" : "Blocked")}<small>${esc(c.email || "Guest")} · ${esc(last?.phone)}</small><small>${list.length} orders · ${money(spent.get(c.id) || 0)} delivered</small></div>${last ? href("order/" + last.id, "Latest #" + last.id, "link") : ""}${href("block/" + c.id, c.active ? "Block" : "Unblock", "outline")}</div>`;
      })
      .join("") || empty("No matching customers")
  );
}
function filterPeople() {
  $("#peopleList").innerHTML = peopleRows(
    $("#people").value.trim().toLowerCase(),
    $("#customerState").value,
  );
}
function block() {
  const c = data.customers.find((x) => x.id === id);
  if (!c) return empty("Customer unavailable");
  let phones = [
    ...new Set(
      data.orders.filter((o) => o.customer === id).map((o) => o.phone),
    ),
  ];
  return (
    back("customers", "Customers") +
    panel(
      (c.active ? "Block " : "Unblock ") + esc(c.name) + "?",
      `<p>${c.active ? "Stops sign-in and new orders on this account. The phone numbers below will also be blocked at checkout, including guest orders." : "Restores account access and removes this account’s phone blocks."}</p><p>${phones.map(esc).join(" · ") || "No previous phone numbers"}</p><p>Past and in-progress orders stay on record.</p>${btn(c.active ? "Confirm block" : "Confirm unblock", "blockCustomer(" + Number(c.active) + ")")}`,
    )
  );
}
async function blockCustomer(block) {
  await api("block", { id, block });
  await refresh("customers", block ? "Customer blocked" : "Customer unblocked");
}
function archiveReview() {
  const kind = location.hash.split("/")[2];
  const entry = data.masters.find((x) => x.id === id && x.kind === kind);
  const affected = data.products.filter((p) =>
    kind === "product"
      ? (p.parent || p.id) === id
      : kind === "variant"
        ? p.id === id
        : entry && normalizeLabel(p[kind]) === normalizeLabel(entry.label),
  );
  if (!entry && !affected.length) return empty("Already removed");
  return (
    back(
      kind === "unit"
        ? "units"
        : kind === "category"
          ? "categories"
          : "products",
      "Return without deleting",
    ) +
    panel(
      "Delete " + kind + " · " + esc(entry?.label || affected[0].name) + "?",
      "<p>This permanently removes the entry and the following " +
        affected.length +
        " packs from future sales. Past orders and archived records are kept. You cannot undo this action.</p>" +
        affected
          .map(
            (v) =>
              '<div class="line">' +
              esc(v.name) +
              " · " +
              esc(v.pack) +
              "</div>",
          )
          .join("") +
        btn(
          "Confirm deletion",
          "removeEntry('" + kind + "'," + affected.length + ")",
          "danger",
        ),
    )
  );
}
async function removeEntry(kind, count) {
  await api("archive", { id, kind, count });
  await refresh(
    kind === "category" ? "categories" : kind === "unit" ? "units" : "products",
    "Removed from sale. Record retained in Archive.",
  );
}
function archive() {
  return (
    head("Archive") +
    '<p>Read-only records of deleted categories, units and product variants.</p><input type="search" placeholder="Search archive" oninput="filterArchive(this.value)"><div class="panel">' +
    data.archive
      .map(
        (x) =>
          `<div class="line retired"><div>${esc(x.label)} ${esc(x.pack)}<small>${esc(x.category)} · ${x.archived_at}</small></div>${badge(x.kind)}</div>`,
      )
      .join("") +
    (data.archive.length ? "" : empty("No archived entries")) +
    "</div>"
  );
}
function filterArchive(q) {
  document
    .querySelectorAll(".retired")
    .forEach(
      (el) =>
        (el.hidden = !el.textContent
          .toLowerCase()
          .includes(q.toLowerCase().trim())),
    );
}
let locationTimer;
function watchDrivers() {
  clearInterval(locationTimer);
  if (!owner || !["dispatch", "order", "team"].includes(route)) return;
  const target = document.createElement("section");
  target.id = "tracking";
  if (route === "order" && order()?.status !== "Out for delivery") return;
  (
    (route === "dispatch" && document.querySelector("main .tools")) ||
    document.querySelector("main .head")
  )?.after(target);
  const read = async () => {
    if (!target.isConnected) return;
    if (document.hidden) {
      target.textContent = "Location updates paused.";
      return;
    }
    try {
      const { positions } = await api("positions");
      if (!target.isConnected || document.hidden) return;
      const rows = positions.filter(
        (x) => route !== "order" || x.rider === order()?.rider,
      );
      target.innerHTML =
        '<div class="panel"><h2>Driver locations · Simulated</h2>' +
        (rows
          .map((v) => {
            const point = v.latitude + "," + v.longitude;
            return `<div class="line"><div><b>${esc(v.name)}</b><small>${esc(point)} · ±${v.accuracy} m</small><small>Updated ${v.age}s ago · ${esc(v.recorded)}</small></div><a class="outline" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat=${v.latitude}&mlon=${v.longitude}#map=16/${v.latitude}/${v.longitude}">View map</a></div>`;
          })
          .join("") || "<small>No recent locations shared.</small>") +
        "</div>";
    } catch {
      target.textContent = "Location updates unavailable.";
    }
  };
  read();
  locationTimer = setInterval(read, 15000);
}
