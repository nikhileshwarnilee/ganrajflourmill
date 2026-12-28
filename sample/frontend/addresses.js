function addressInputs(v = {}, checkout = false) {
  const field = (k, l, required = true, attr = "") =>
    input(
      k,
      l,
      "text",
      v[k] ?? (k === "city" ? "Pune" : k === "recipient" ? user.name : ""),
      required,
      'maxlength="100" ' + attr,
    );
  return `<div class="addressForm">
 ${field("recipient", "Recipient name", true, 'autocomplete="name"')}${input("phone", "Mobile number", "tel", v.phone || "", true, 'maxlength="10" autocomplete="tel-national"')}
 ${field("flat", places.flat)}${field("building", places.building + " (optional)", false)}
 ${field("street", places.street)}${field("area", places.area)}
 ${field("city", places.city)}${pinList(v.pin)}
 ${field("landmark", "Landmark (optional)", false)}${field("label", "Address label (Home, Office…)", false)}
 </div>${area("instructions", "Delivery instructions (optional)", v.instructions || "", false)}
 ${checkout && signed() ? '<label><input type="checkbox" name="save_address"> Save as a new address</label>' : ""}`;
}
function deliveryChoices() {
  const saved = data.addresses;
  const recent = data.orders[0]?.destination;
  return (
    (saved.length
      ? `<label>Choose a delivery address<select onchange="chooseAddress(this.value)"><option value="">Select a saved address or enter a new one</option>${saved.map((v) => `<option value="${v.id}">${esc(v.label || v.recipient)} · ${esc(v.flat)} · ${esc(v.area)} · ${esc(v.pin)}</option>`).join("")}<option value="new">Enter another address</option></select></label>`
      : "") +
    '<div id="addressFields">' +
    addressInputs(saved.length || signed() ? {} : recent || {}, true) +
    "</div>"
  );
}
function chooseAddress(key) {
  const value = data.addresses.find((x) => x.id == key);
  $("#addressFields").innerHTML = addressInputs(value || {}, true);
}
function addressBook() {
  if (!signed()) return href("login", "Sign in", "primary");
  return (
    back("account", "Account") +
    head(
      "My addresses",
      href("address", icon("plus") + "New address", "primary"),
    ) +
    (data.addresses
      .map((v) =>
        panel(
          esc(v.label || v.area),
          "<b>" +
            esc(v.recipient) +
            " · " +
            esc(v.phone) +
            "</b>" +
            addressDisplay({ destination: v }) +
            '<div class="flex">' +
            href("address/" + v.id, "Edit", "outline") +
            href("forget/" + v.id, "Remove", "danger") +
            "</div>",
        ),
      )
      .join("") || empty("No saved addresses yet"))
  );
}
function addressEdit() {
  const v = data.addresses.find((x) => x.id === id);
  if (!signed() || (id && !v)) return empty("Address unavailable");
  return (
    back("addresses", "My addresses") +
    '<div class="narrow">' +
    (route === "forget"
      ? panel(
          "Remove address?",
          addressDisplay({ destination: v }) +
            form("removeAddress", hidden("id", id), "Remove address"),
        )
      : panel(
          id ? "Edit address" : "New address",
          form(
            "address",
            hidden("id", id) + addressInputs(v || {}),
            "Save address",
          ),
        )) +
    "</div>"
  );
}
