const places = {
  label: "Address label",
  flat: "Flat / house no.",
  building: "Building / society",
  street: "Street / road",
  area: "Area / locality",
  landmark: "Landmark",
  city: "City",
  pin: "PIN code",
  instructions: "Delivery instructions",
};
function addressDisplay(o) {
  if (!o.destination)
    return o.address
      ? "<p>" + esc(o.address) + "</p>"
      : "<p>Address hidden after delivery.</p>";
  return (
    '<dl class="addressDetails">' +
    Object.entries(places)
      .filter(([k]) => o.destination[k])
      .map(
        ([k, l]) =>
          "<div><dt>" + l + "</dt><dd>" + esc(o.destination[k]) + "</dd></div>",
      )
      .join("") +
    "</dl>"
  );
}
function searchFields(target) {
  const fields = {
    all: "All fields",
    id: "Order number",
    recipient: "Customer",
    phone: "Mobile",
    ...places,
    driver: "Driver",
    products: "Product or pack",
  };
  return `<div class="tools lookup"><select id="byField" aria-label="Filter by field" onchange="${target}()">${Object.entries(
    fields,
  )
    .map(([k, v]) => `<option value="${k}">${v}</option>`)
    .join(
      "",
    )}</select><input type="search" id="query" placeholder="Search orders and addresses" oninput="${target}()" aria-label="Search orders and addresses"></div>`;
}
function matchesOrder(o) {
  const k = $("#byField")?.value || "all",
    q = $("#query").value.trim().toLowerCase();
  const fields = {
    ...o.destination,
    id: "#" + o.id,
    recipient: o.recipient,
    phone: o.phone,
    driver: o.driver,
    products: items(o)
      .map((p) => p.name + " " + p.pack)
      .join(" "),
    address: o.address,
  };
  return (
    k === "all" ? Object.values(fields).join(" ") : String(fields[k] || "")
  )
    .toLowerCase()
    .includes(q);
}
function filterBoard() {
  const result = $("#filteredBoard");
  const list = data.orders.filter((o) => live(o) && matchesOrder(o));
  result.innerHTML = board(dispatchSections(list));
}
function dispatchSections(list) {
  if (driver)
    return [
      ["On the way", list.filter((o) => o.status === "Out for delivery")],
      ["Fully ready", list.filter((o) => o.status === "Ready" && !partial(o))],
      [
        "Partially ready",
        list.filter((o) => o.status === "Ready" && partial(o)),
      ],
    ].sort((a, b) => Number(!a[1].length) - Number(!b[1].length));
  const stages = ["Preparing", "Ready", "Out for delivery"];
  const groups = stages.map((st) => [
    st === "Preparing"
      ? "To prepare & assign"
      : st === "Ready"
        ? "Ready for pickup"
        : st,
    list.filter(
      (o) => o.status === st || (st === "Preparing" && o.status === "Placed"),
    ),
  ]);
  return groups;
}
function dispatchBoard() {
  return (
    searchFields("filterBoard") +
    '<div id="filteredBoard">' +
    board(dispatchSections(data.orders)) +
    "</div>"
  );
}
